const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { GENESIS_HASH, computeAuditEntryHash } = require('../utils/crypto');

let connectionString = env.DATABASE_URL || process.env.DATABASE_URL || '';

// Force SSL with rejectUnauthorized: false whenever NODE_ENV === 'production',
// DATABASE_URL contains 'supabase', or when explicitly enabled / connecting to cloud hosts
const isSSL =
  process.env.NODE_ENV === 'production' ||
  env.NODE_ENV === 'production' ||
  connectionString.includes('supabase') ||
  process.env.DB_SSL === 'true' ||
  process.env.DB_SSL === '1' ||
  env.DB_SSL === true ||
  connectionString.includes('render.com') ||
  connectionString.includes('neon.tech') ||
  connectionString.includes('pooler.supabase.com');

const poolConfig = {};

if (isSSL) {
  // Strip strict sslmode query parameters (e.g. ?sslmode=require, ?sslmode=verify-full)
  // so pg does not enforce strict CA certificate chain verification against Supabase/Render
  try {
    const urlObj = new URL(connectionString);
    urlObj.searchParams.delete('sslmode');
    connectionString = urlObj.toString();
  } catch {
    connectionString = connectionString.replace(/[?&]sslmode=[^&]+/g, '').replace(/\?$/, '');
  }

  poolConfig.connectionString = connectionString;
  poolConfig.ssl = {
    rejectUnauthorized: false,
  };
} else {
  poolConfig.connectionString = connectionString;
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

/**
 * Automatically creates all tables and idempotently initializes the schema
 * on server startup if not already existing.
 */
async function initDatabase() {
  console.log('🔄 Initializing and verifying database schema...');
  const client = await getClient();
  try {
    const schemaPath = path.resolve(__dirname, 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const sql = fs.readFileSync(schemaPath, 'utf8');
      await client.query(sql);
    }

    // Ensure backwards-compatible column additions for partially created schemas
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(255);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS category VARCHAR(100);
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS serial_number VARCHAR(100);
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS seizure_address TEXT;
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS witness_name VARCHAR(255);
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS witness_contact VARCHAR(100);
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS latitude DECIMAL(10, 8);
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS longitude DECIMAL(11, 8);
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS review_remarks TEXT;
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS reviewed_by UUID;
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb;
    `);

    // Ensure attachments column exists
    await client.query(`
      ALTER TABLE evidence ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb;
    `);

    // Ensure Genesis block exists in audit_logs
    const auditCountRes = await client.query('SELECT COUNT(*) FROM audit_logs');
    const count = parseInt(auditCountRes.rows[0].count, 10);
    if (count === 0) {
      const genesisTimestamp = new Date().toISOString();
      const genesisAction = 'SYSTEM_GENESIS';
      const genesisMetadata = {
        description: 'Secura Forensic Vault Chain of Custody Initialized',
        version: '1.0.0',
        environment: env.NODE_ENV || 'production',
      };
      const genesisEntryHash = computeAuditEntryHash({
        prevHash: GENESIS_HASH,
        timestamp: genesisTimestamp,
        userId: null,
        action: genesisAction,
        evidenceId: null,
        metadata: genesisMetadata,
      });

      await client.query(
        `INSERT INTO audit_logs (timestamp, user_id, role, action, evidence_id, ip_address, user_agent, metadata, prev_hash, entry_hash)
         VALUES ($1, NULL, 'SYSTEM', $2, NULL, '127.0.0.1', 'SYSTEM_INIT', $3, $4, $5)`,
        [genesisTimestamp, genesisAction, JSON.stringify(genesisMetadata), GENESIS_HASH, genesisEntryHash]
      );
      console.log('⛓️ Cryptographic Audit Log Genesis Block Anchored.');
    }

    console.log('✅ Database schema verified & ready.');
  } catch (err) {
    console.error('❌ Failed to auto-initialize database schema on startup:', err);
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  query,
  getClient,
  initDatabase,
};

