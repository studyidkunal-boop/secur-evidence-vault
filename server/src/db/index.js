const { Pool } = require('pg');
const env = require('../config/env');

const connectionString = env.DATABASE_URL || process.env.DATABASE_URL;

const poolConfig = {
  connectionString,
};

// Enable SSL with rejectUnauthorized: false whenever DB_SSL is 'true', NODE_ENV is 'production',
// or when connecting to remote cloud databases (Supabase / Render / Neon)
const isSSL =
  process.env.DB_SSL === 'true' ||
  process.env.DB_SSL === '1' ||
  env.DB_SSL === true ||
  process.env.NODE_ENV === 'production' ||
  env.NODE_ENV === 'production' ||
  (typeof connectionString === 'string' &&
    (connectionString.includes('supabase.co') ||
      connectionString.includes('render.com') ||
      connectionString.includes('neon.tech') ||
      connectionString.includes('pooler.supabase.com')));

if (isSSL) {
  poolConfig.ssl = {
    rejectUnauthorized: false,
  };
}

const pool = new Pool(poolConfig);

pool.on('connect', () => {
  if (env.NODE_ENV !== 'test') {
    // Connection established
  }
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client:', err);
});

/**
 * Execute parameterized query against the database pool
 * @param {string} text - SQL query with parameter placeholders ($1, $2)
 * @param {Array} params - Array of parameter values
 */
const query = (text, params) => pool.query(text, params);

/**
 * Get a client from the pool for multi-statement transactions
 */
const getClient = () => pool.connect();

module.exports = {
  pool,
  query,
  getClient,
};

