const readline = require('readline');
const { pool } = require('../config/db');
const { hashPassword, exceedsBcryptByteLimit } = require('../utils/password');
const { normalizeEmail } = require('../validators/authValidator');

function prompt(question, hidden = false) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    if (!hidden) {
      rl.question(question, (answer) => {
        rl.close();
        resolve(answer);
      });
      return;
    }

    rl.stdoutMuted = true;
    rl.question(question, (answer) => {
      rl.close();
      console.log('');
      resolve(answer);
    });
    rl._writeToOutput = function writeMuted(stringToWrite) {
      if (rl.stdoutMuted && !stringToWrite.includes(question)) {
        rl.output.write('*');
      } else {
        rl.output.write(stringToWrite);
      }
    };
  });
}

async function createAdmin() {
  try {
    const fullName = (process.env.ADMIN_NAME || (await prompt('Admin Full Name: '))).trim();
    const emailRaw = process.env.ADMIN_EMAIL || (await prompt('Admin Email: '));
    const email = normalizeEmail(emailRaw);
    const password = process.env.ADMIN_PASSWORD || (await prompt('Admin Password (min 8 chars): ', true));

    if (!fullName || fullName.length < 2) {
      throw new Error('Admin full name must be at least 2 characters.');
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Valid admin email is required.');
    }
    if (!password || password.length < 8) {
      throw new Error('Admin password must be at least 8 characters.');
    }
    if (exceedsBcryptByteLimit(password)) {
      throw new Error('Admin password exceeds maximum bcrypt limit of 72 bytes.');
    }

    const existing = await pool.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [email]
    );

    if (existing.rows.length > 0) {
      throw new Error(`A user with email "${email}" already exists.`);
    }

    const passwordHash = await hashPassword(password);
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, 'admin')
       RETURNING id, full_name, email, role, created_at`,
      [fullName, email, passwordHash]
    );

    console.log('Admin account created successfully:', result.rows[0]);
  } finally {
    await pool.end();
  }
}

createAdmin().catch((err) => {
  console.error('Failed to create admin:', err.message);
  process.exit(1);
});
