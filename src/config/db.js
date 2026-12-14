const sqlite3 = require("sqlite3").verbose();
const { Pool } = require("pg");
const path = require("path");

const medicalColumns = [
  { name: "medico_responsable", type: "TEXT" },
  { name: "especialidad", type: "TEXT" },
  { name: "fecha_consulta", type: "TEXT" },
  { name: "observaciones", type: "TEXT" }
];

const createSqliteDb = () => {
  const dbPath = path.resolve(__dirname, "../../database/miapi.db");

  const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error("Error al conectar con SQLite:", err.message);
    } else {
      console.log("Conectado a SQLite");
    }
  });

  const ready = new Promise((resolve, reject) => {
    db.serialize(() => {
      db.run(`
        CREATE TABLE IF NOT EXISTS empleados (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          nombre TEXT NOT NULL,
          apellido TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,
          puesto TEXT NOT NULL,
          salario REAL NOT NULL CHECK (salario > 0),
          medico_responsable TEXT,
          especialidad TEXT,
          fecha_consulta TEXT,
          observaciones TEXT
        )
      `, (createError) => {
        if (createError) {
          reject(createError);
        }
      });

      db.all("PRAGMA table_info(empleados)", [], (pragmaError, columns) => {
        if (pragmaError) {
          reject(pragmaError);
          return;
        }

        const existingColumns = new Set(columns.map((column) => column.name));
        const missingColumns = medicalColumns.filter(({ name }) => !existingColumns.has(name));
        const addNextColumn = () => {
          const column = missingColumns.shift();
          if (!column) {
            console.log("Tabla empleados verificada correctamente");
            resolve();
            return;
          }

          db.run(`ALTER TABLE empleados ADD COLUMN ${column.name} ${column.type}`, (alterError) => {
            if (alterError) {
              reject(alterError);
              return;
            }

            addNextColumn();
          });
        };

        addNextColumn();
      });
    });
  });

  return {
    all: (sql, params, callback) => {
      if (typeof params === "function") {
        callback = params;
        params = [];
      }
      ready.then(() => db.all(sql, params, callback), (err) => callback(err));
    },
    get: (sql, params, callback) => {
      if (typeof params === "function") {
        callback = params;
        params = [];
      }
      ready.then(() => db.get(sql, params, callback), (err) => callback(err));
    },
    run: (sql, params, callback) => {
      if (typeof params === "function") {
        callback = params;
        params = [];
      }
      ready.then(() => {
        db.run(sql, params, function (err) {
          if (err) {
            return callback(err);
          }

          callback(null, {
            changes: this.changes,
            lastID: this.lastID
          });
        });
      }, (err) => callback(err));
    },
    close: (callback) => db.close(callback)
  };
};

const createPostgresDb = () => {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false
  });

  pool.on("error", (err) => {
    console.error("Unexpected PostgreSQL error", err);
  });

  const ready = pool.query(`
    CREATE TABLE IF NOT EXISTS empleados (
      id SERIAL PRIMARY KEY,
      nombre TEXT NOT NULL,
      apellido TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      puesto TEXT NOT NULL,
      salario NUMERIC NOT NULL CHECK (salario > 0),
      medico_responsable TEXT,
      especialidad TEXT,
      fecha_consulta TEXT,
      observaciones TEXT
    )
  `)
    .then(() => medicalColumns.reduce(
      (migration, { name, type }) => migration.then(
        () => pool.query(`ALTER TABLE empleados ADD COLUMN IF NOT EXISTS ${name} ${type}`)
      ),
      Promise.resolve()
    ))
    .then(() => console.log("Conectado a PostgreSQL"));
  ready.catch((err) => console.error("Error al inicializar PostgreSQL:", err.message));

  const toPostgresSql = (sql) => {
    let parameterIndex = 0;
    return sql.replace(/\?/g, () => `$${++parameterIndex}`);
  };

  return {
    all: (sql, params, callback) => {
      if (typeof params === "function") {
        callback = params;
        params = [];
      }

      ready
        .then(() => pool.query(toPostgresSql(sql), params))
        .then((result) => callback(null, result.rows))
        .catch((err) => callback(err));
    },
    get: (sql, params, callback) => {
      if (typeof params === "function") {
        callback = params;
        params = [];
      }

      ready
        .then(() => pool.query(toPostgresSql(sql), params))
        .then((result) => callback(null, result.rows[0] || null))
        .catch((err) => callback(err));
    },
    run: (sql, params, callback) => {
      if (typeof params === "function") {
        callback = params;
        params = [];
      }

      ready
        .then(() => pool.query(toPostgresSql(sql), params))
        .then((result) => {
          const lastRowId = result.rows?.[0]?.id ?? null;
          callback(null, {
            changes: result.rowCount || 0,
            lastID: lastRowId
          });
        })
        .catch((err) => callback(err));
    },
    close: (callback) => {
      pool.end().then(() => callback && callback()).catch((err) => callback && callback(err));
    }
  };
};

const db = process.env.DATABASE_URL ? createPostgresDb() : createSqliteDb();

module.exports = db;
