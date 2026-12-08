# Module 9 Phase A — Database and backend foundation

**Phase A user-approved. Migration 011 is applied and verified on local development `cineview`.**

Migration `011_cinema_location_details.sql` adds nullable double-precision `latitude` and `longitude`, a nullable `phone_number`, and a non-null `TEXT[]` of `facilities` defaulting to an empty array. PostgreSQL enforces both coordinate bounds and requires the two coordinates to be set or cleared together. Existing cinemas retain their IDs, addresses, `image_path`, and booking relationships. Legacy records get null coordinates and phone with an empty facilities list. No real cinema metadata was inferred or added.

## API

- `GET /api/cinemas?city=Islamabad&q=centaurus` returns `{ "success": true, "cinemas": [...] }`. The existing `location` alias still works, and `search` aliases `q`. City matches exactly and name matches a literal substring, both case-insensitively. Filters can be combined. Empty results return an empty list.
- `GET /api/cinemas/:id` returns `{ "success": true, "cinema": {...} }`. Both public routes allow guests. Invalid IDs or malformed filters return 400. Missing and inactive cinema IDs return 404. Listings exclude inactive cinemas.
- Admin routes remain `GET /api/admin/cinemas`, `POST /api/admin/cinemas` and `PUT /api/admin/cinemas/:id`. Their existing envelopes, authorization and multipart `image` handling are preserved. The same four metadata fields appear in the cinema record. Admin responses retain their existing additional fields.

Example public details response with missing optional metadata. The identity values below are illustrative.

```json
{
  "success": true,
  "cinema": {
    "id": 123,
    "name": "Example Cinema",
    "city": "Example City",
    "address": "123 Example Avenue",
    "imagePath": null,
    "latitude": null,
    "longitude": null,
    "phoneNumber": null,
    "facilities": []
  }
}
```

Submit JSON numbers or multipart decimal strings for coordinates. For facilities, send a JSON array, a multipart JSON-array string, or repeated multipart `facilities` fields. Facility labels are trimmed and deduplicated. On edit, omitted fields keep their values, and either axis can be edited independently when the merged pair is complete. To clear the location, send both axes as JSON null or blank multipart fields. To clear the public phone or facilities, send JSON null or a blank multipart value. An empty array also clears facilities. Phone validation checks format and digit count. The system does not verify that a number is in service. Enter only a cinema's verified public number.

No customer location is collected. Maps, distance calculations, preferred cinemas, and discovery UI remain for later phases.

## Files

- `database/migrations/011_cinema_location_details.sql`
- `backend/src/controllers/cinemaController.js` and `backend/src/routes/cinemaRoutes.js`
- `backend/src/services/showtimeService.js` and `backend/src/services/adminCinemaService.js`
- `backend/src/validators/showtimeValidator.js` and `backend/src/validators/cinemaLocationValidator.js`
- `backend/tests/cinemaLocation.test.js` and this handoff

## Verification

- Confirmed the live loopback connection was to `cineview_test`. The migration runner skipped 001–010 and recorded 011. Pre/post checksums and counts matched for 5 cinemas (including existing image paths), 11 halls, 1,062 hall seats, and 396 showtimes. Booking, booking-seat, reservation, and reservation-seat tables matched and were empty at migration time.
- `node --test backend/tests/cinemaLocation.test.js` passed 5/5. Coverage includes database constraints and defaults, valid boundaries and zero, invalid payloads, multipart image retention and failed-upload cleanup, partial edits and clearing values, public filtering and details, admin authorization, existing cinema and showtime endpoints, and preserving a populated live hold. Comprehensive regression was outside this phase.
- HEAD remains at `1da315afb927ebf47b000526c3fe58eff6ed5f48`. The pre-existing untracked `CineView.code-workspace` was left alone. Changes are uncommitted.

## Development deployment — 2026-12-09

- Verified the live target was `cineview` on `127.0.0.1:5432`, running PostgreSQL 19.0. Only 011 was pending. Used matching PostgreSQL 19.0 tools and exported the same database snapshot for the backup and pre-migration fingerprints.
- Backup: `%LOCALAPPDATA%/CineView/Backups/cineview-before-011-2026-12-08T21-16-17-764Z.dump` (93,624 bytes). SHA-256: `3c717f26b4e1577a187e31a70d4319b2595dc201269509e5ca8190ded3b72b12`. The archive catalog listed the expected table data, and `pg_restore` decoded the entire archive to the null device. A restore into a separate database was outside this verification.
- Confirmed the target again before running the migrations. The runner skipped 001–010 and recorded 011. Pre- and post-migration row fingerprints matched for 5 cinemas, 11 halls, 1,146 hall seats, 356 showtimes, 13 bookings, 15 booking seats, 17 payments, 31 reservations, 0 reservation seats, 15 movies, and 4 users.
- Verified the four columns, the empty facilities default, and all three validated constraints. All five existing cinemas have null coordinates, null phone numbers, and an empty facilities array.
- Read-only HTTP checks against the local app and migrated database verified the guest list, all five details responses, the combined city/name filter, HTTP 400 for an invalid ID, and HTTP 404 for a missing ID. Development had no inactive cinemas. Inactive exclusion was exercised earlier on `cineview_test`.

## Deployment procedure for another unmigrated development database

1. Pause the development app and other writers. In a fresh PowerShell, verify the backend's development environment and PostgreSQL client target agree on host, port, role, and database. Keep credentials out of the command line and shell history. The example uses password prompts and assumes the PostgreSQL binaries are on PATH.
2. Verify the connection. Set the following values to those used by the development backend. Stop unless `current_database()` is `cineview`, the server address and port match, and migrations 001–010 are recorded.

   ```powershell
   $cineviewDbHost = '127.0.0.1'
   $cineviewDbPort = 5432
   $cineviewDbRole = 'cineview_app'
   $cineviewDbTarget = @('-h', $cineviewDbHost, '-p', $cineviewDbPort, '-U', $cineviewDbRole, '-d', 'cineview')
   psql @cineviewDbTarget -W -v ON_ERROR_STOP=1 -c "SELECT current_database(), inet_server_addr(), inet_server_port(); SELECT filename FROM schema_migrations ORDER BY filename;"
   if ($LASTEXITCODE -ne 0) { throw 'Development database verification failed.' }
   ```

3. Take a custom-format backup outside the repository and validate it before migrating. Use a private backup location. For stronger validation, restore it into a separate disposable PostgreSQL database and verify cinema, hall, showtime, booking and reservation counts there. Never restore over `cineview` for this check.

   ```powershell
   $cineviewBackup = Join-Path $env:LOCALAPPDATA "cineview-before-011-$(Get-Date -Format yyyyMMdd-HHmmss).dump"
   pg_dump @cineviewDbTarget -W -Fc -f $cineviewBackup
   if ($LASTEXITCODE -ne 0) { throw 'Development backup failed.' }
   pg_restore --list $cineviewBackup
   if ($LASTEXITCODE -ne 0) { throw 'Backup archive validation failed.' }
   ```

4. From the repository root, run the normal migration runner with the verified development environment. Ensure inherited settings do not direct it to another database. Confirm it skips 001–010 and reports 011 on `cineview`.

   ```powershell
   $env:NODE_ENV = 'development'
   $env:DB_HOST = $cineviewDbHost
   $env:DB_PORT = "$cineviewDbPort"
   $env:DB_USER = $cineviewDbRole
   $env:DB_NAME = 'cineview'
   npm.cmd --prefix backend run migrate
   if ($LASTEXITCODE -ne 0) { throw 'Development migration failed.' }
   ```

5. Verify the 011 record, all three validated constraints, and the legacy defaults using the same PostgreSQL connection. Compare the existing cinema and related table counts and check cinema IDs, addresses and image paths against the backup. Restart the app and smoke-test `GET /api/cinemas` and an active cinema's details.

   ```powershell
   psql @cineviewDbTarget -W -v ON_ERROR_STOP=1 -c "SELECT filename FROM schema_migrations WHERE filename = '011_cinema_location_details.sql'; SELECT conname, convalidated, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'cinemas'::regclass AND conname IN ('cinemas_latitude_range','cinemas_longitude_range','cinemas_coordinate_pair'); SELECT count(*) AS cinemas, count(*) FILTER (WHERE latitude IS NULL AND longitude IS NULL AND phone_number IS NULL AND facilities = ARRAY[]::text[]) AS empty_metadata FROM cinemas;"
   if ($LASTEXITCODE -ne 0) { throw 'Post-migration verification failed.' }
   ```
