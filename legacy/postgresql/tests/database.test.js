const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");

test("DB_SSL enables certificate-verified TLS for both connection formats", () => {
  for (const databaseUrl of ["", "postgresql://audit:audit@localhost/audit"]) {
    const output = execFileSync(
      process.execPath,
      [
        "-e",
        `
      const db = require('./server/config/database');
      console.log(JSON.stringify(db.options.ssl));
      db.end();
    `,
      ],
      {
        cwd: require("node:path").resolve(__dirname, ".."),
        env: { ...process.env, DATABASE_URL: databaseUrl, DB_SSL: "true" },
        encoding: "utf8",
      },
    );
    assert.deepEqual(JSON.parse(output), { rejectUnauthorized: true });
  }
});

test("Production refuses a placeholder or short JWT secret", () => {
  for (const secret of ["replace_with_a_long_random_secret", "short"]) {
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          [
            "-e",
            `
      try { require('./server/app'); process.exit(0); }
      catch (error) {
        if (error.message.startsWith('Production requires a random JWT_SECRET')) process.exit(42);
        process.exit(43);
      }
    `,
          ],
          {
            cwd: require("node:path").resolve(__dirname, ".."),
            env: { ...process.env, NODE_ENV: "production", JWT_SECRET: secret },
            stdio: "pipe",
          },
        ),
      (error) => error.status === 42,
    );
  }
});
