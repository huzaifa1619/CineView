const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const { requirePositiveInteger, requireQueryString } = require('../utils/adminInput');
const { requireActiveAccount, revokeAll } = require('./accountSessions');
const { buildCsv } = require('../utils/csv');

function buildUserFilters({ q = '', role = '', status = '', joinedRange = '' }) {
  const conditions = [];
  const params = [];

  if (q) {
    params.push(`%${requireQueryString(q, 'Search')}%`);
    conditions.push(`(u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
  }

  if (role && role !== 'all') {
    params.push(role);
    conditions.push(`u.role = $${params.length}`);
  }

  if (status === 'active') {
    conditions.push('u.is_active = TRUE');
  } else if (status === 'inactive') {
    conditions.push('u.is_active = FALSE AND u.deleted_at IS NULL');
  } else if (status === 'deleted') {
    conditions.push('u.deleted_at IS NOT NULL');
  }

  if (joinedRange === '7d') {
    conditions.push("u.created_at >= NOW() - INTERVAL '7 days'");
  } else if (joinedRange === '30d') {
    conditions.push("u.created_at >= NOW() - INTERVAL '30 days'");
  } else if (joinedRange === '90d') {
    conditions.push("u.created_at >= NOW() - INTERVAL '90 days'");
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

function userOrder(sort) {
  if (sort === 'oldest') return 'u.created_at ASC, u.id ASC';
  if (sort === 'name') return 'LOWER(u.full_name), u.id ASC';
  return 'u.created_at DESC, u.id DESC';
}

async function listAdminUsers({ q = '', role = '', status = '', joinedRange = '', page = 1, limit = 10, sort } = {}) {
  const { whereClause, params } = buildUserFilters({ q, role, status, joinedRange });

  const statsRes = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE role = 'user' AND deleted_at IS NULL)::int AS total_customers,
       COUNT(*) FILTER (WHERE role = 'user' AND deleted_at IS NULL AND created_at >= NOW() - INTERVAL '30 days')::int AS new_last_30d,
       COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_accounts,
       COUNT(*) FILTER (WHERE deleted_at IS NULL)::int AS total_accounts,
       COUNT(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS deleted_accounts,
       (SELECT COUNT(*)::int FROM bookings WHERE booking_status = 'confirmed') AS total_bookings
     FROM users`
  );

  const countRes = await db.query(`SELECT COUNT(*)::int AS total FROM users u ${whereClause}`, params);

  const safeLimit = Math.min(requirePositiveInteger(limit, 'Limit'), 100);
  const safePage = requirePositiveInteger(page, 'Page');
  const offset = (safePage - 1) * safeLimit;
  const listParams = [...params, safeLimit, offset];

  const rowsRes = await db.query(
    `SELECT
       u.id,
       u.full_name AS "fullName",
       CASE WHEN u.deleted_at IS NULL THEN u.email END AS email,
       u.role,
       u.is_active AS "isActive",
       (u.deleted_at IS NOT NULL) AS "isDeleted",
       u.created_at AS "createdAt",
       COUNT(b.id) FILTER (WHERE b.booking_status = 'confirmed')::int AS "totalBookings",
       COALESCE(SUM(b.total_amount) FILTER (WHERE b.booking_status = 'confirmed'), 0)::numeric(12,2) AS "totalSpent"
     FROM users u
     LEFT JOIN bookings b ON b.user_id = u.id
     ${whereClause}
     GROUP BY u.id
     ORDER BY ${userOrder(sort)}
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  return {
    users: rowsRes.rows.map((u) => ({
      ...u,
      totalSpent: Number(u.totalSpent) || 0,
    })),
    total: countRes.rows[0]?.total ?? 0,
    page: safePage,
    limit: safeLimit,
    stats: statsRes.rows[0],
  };
}

async function getAdminUserDetail(id) {
  const userRes = await db.query(
    `SELECT
       u.id,
       u.full_name AS "fullName",
       CASE WHEN u.deleted_at IS NULL THEN u.email END AS email,
       u.role,
       u.is_active AS "isActive",
       (u.deleted_at IS NOT NULL) AS "isDeleted",
       u.created_at AS "createdAt",
       (SELECT COUNT(*)::int FROM bookings b WHERE b.user_id = u.id AND b.booking_status = 'confirmed') AS "totalBookings"
     FROM users u
     WHERE u.id = $1
     LIMIT 1`,
    [id]
  );

  if (userRes.rows.length === 0) {
    throw new ApiError(404, 'User not found.');
  }

  const bookingsRes = await db.query(
    `SELECT
       b.id,
       b.booking_reference AS "bookingReference",
       b.total_amount AS "totalAmount",
       b.booking_status AS "bookingStatus",
       b.cancelled_at AS "cancelledAt", b.refund_amount AS "refundAmount",
       b.created_at AS "createdAt",
       m.title AS "movieTitle",
       b.cinema_name AS "cinemaName",
       ch.name AS "hallName",
       s.start_time AS "showtimeStart",
       COALESCE(
         ARRAY_AGG(bs.row_label || bs.seat_number ORDER BY bs.row_label, bs.seat_number)
         FILTER (WHERE bs.id IS NOT NULL),
         ARRAY[]::text[]
       ) AS seats
     FROM bookings b
     JOIN showtimes s ON s.id = b.showtime_id
     JOIN movies m ON m.id = s.movie_id
     JOIN cinema_halls ch ON ch.id = s.hall_id
     LEFT JOIN booking_seats bs ON bs.booking_id = b.id
     WHERE b.user_id = $1
     GROUP BY b.id, m.id, ch.id, s.id
     ORDER BY b.created_at DESC
     LIMIT 25`,
    [id]
  );

  return {
    user: userRes.rows[0],
    bookings: bookingsRes.rows.map((b) => ({
      ...b,
      totalAmount: Number(b.totalAmount) || 0,
      refundAmount: b.refundAmount == null ? null : Number(b.refundAmount),
    })),
  };
}

async function updateUserStatus(targetId, { isActive }, actingAdminId, sessionId) {
  const id = Number(targetId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError(400, 'A valid user ID is required.');
  if (typeof isActive !== 'boolean') {
    throw new ApiError(400, 'isActive boolean value is required.');
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(724913, 8)');
    const actor = await requireActiveAccount(client, actingAdminId, sessionId, { lock: true });
    if (actor.role !== 'admin') throw new ApiError(403, 'An active administrator account is required.');

    const targetRes = await client.query(
      'SELECT id, full_name, email, role, is_active, created_at, deleted_at FROM users WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (targetRes.rows.length === 0) {
      throw new ApiError(404, 'User not found.');
    }
    const target = targetRes.rows[0];
    if (target.deleted_at) throw new ApiError(409, 'Deleted accounts cannot be reactivated.');

    if (id === Number(actingAdminId) && isActive === false) {
      throw new ApiError(400, 'You cannot deactivate your own admin account.');
    }

    if (target.role === 'admin' && target.is_active && isActive === false) {
      const activeAdminCountRes = await client.query(
        "SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'admin' AND is_active = TRUE"
      );
      if (activeAdminCountRes.rows[0].cnt <= 1) {
        throw new ApiError(409, 'Cannot deactivate the last active administrator account.');
      }
    }

    const updateRes = await client.query(
      `UPDATE users
       SET is_active = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, full_name AS "fullName", email, role, is_active AS "isActive", created_at AS "createdAt"`,
      [isActive, id]
    );

    if (!isActive) await revokeAll(client, id);
    await client.query('COMMIT');
    return updateRes.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function exportUsersCsv(filters = {}) {
  const { whereClause, params } = buildUserFilters(filters);
  const res = await db.query(
    `SELECT
       u.id,
       u.full_name,
       CASE WHEN u.deleted_at IS NULL THEN u.email END AS email,
       u.role,
       CASE WHEN u.deleted_at IS NOT NULL THEN 'Deleted' WHEN u.is_active THEN 'Active' ELSE 'Inactive' END AS status,
       TO_CHAR(u.created_at AT TIME ZONE 'Asia/Karachi', 'YYYY-MM-DD HH24:MI') AS joined_pkt,
       COUNT(b.id) FILTER (WHERE b.booking_status = 'confirmed')::int AS total_bookings,
       COALESCE(SUM(b.total_amount) FILTER (WHERE b.booking_status = 'confirmed'), 0)::numeric(12,2) AS total_spent
     FROM users u
     LEFT JOIN bookings b ON b.user_id = u.id
     ${whereClause}
     GROUP BY u.id
     ORDER BY ${userOrder(filters.sort)}`,
    params
  );

  const headers = ['ID', 'Full Name', 'Email', 'Role', 'Status', 'Joined (PKT)', 'Total Bookings', 'Total Spent (PKR)'];
  const rows = res.rows.map((r) => [
    r.id,
    r.full_name,
    r.email,
    r.role,
    r.status,
    r.joined_pkt,
    r.total_bookings,
    r.total_spent,
  ]);

  return buildCsv(headers, rows);
}

module.exports = {
  listAdminUsers,
  getAdminUserDetail,
  updateUserStatus,
  exportUsersCsv,
};
