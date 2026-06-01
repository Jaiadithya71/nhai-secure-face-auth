import SQLite from 'react-native-sqlite-storage';
import { getOrCreateMasterKey, encryptAES256, decryptAES256, hmacSha256 } from '../utils/crypto';

SQLite.enablePromise(true);

export interface Personnel {
  id: string;
  name: string;
  role: string;
  department: string;
  faceEmbedding: number[]; // 512-dim float array
  createdAt: number;
}

export interface AttendanceLog {
  id: string;
  personnelId: string;
  authTimestamp: number;
  livenessStatus: number; // 0 = failed, 1 = active passed, 2 = all passed
  confidenceScore: number; // cosine similarity score
  signedChecksum: string; // tamper-proof HMAC
  syncState: number; // 0 = unsynced, 1 = synced
}

let dbInstance: SQLite.SQLiteDatabase | null = null;

// Opens and initializes the database
export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }

  try {
    const masterKey = await getOrCreateMasterKey();
    
    // Open the SQLite database
    const db = await SQLite.openDatabase({
      name: 'nhai_faceauth.db',
      location: 'default',
      // If SQLCipher compilation is supported natively, we pass key
      key: masterKey
    } as any);

    // Create Tables
    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS enrolled_personnel (
        id TEXT PRIMARY KEY NOT NULL,
        name_enc TEXT NOT NULL,
        role_enc TEXT NOT NULL,
        department_enc TEXT NOT NULL,
        face_embedding_enc TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);

    await db.executeSql(`
      CREATE TABLE IF NOT EXISTS offline_attendance_log (
        id TEXT PRIMARY KEY NOT NULL,
        personnel_id TEXT NOT NULL,
        auth_timestamp INTEGER NOT NULL,
        liveness_status INTEGER NOT NULL,
        confidence_score REAL NOT NULL,
        signed_checksum TEXT NOT NULL,
        sync_state INTEGER DEFAULT 0
      );
    `);

    dbInstance = db;
    console.log("Database initialized and tables verified successfully.");
    
    // Proactively seed database if empty
    await seedDatabaseIfEmpty();

    return db;
  } catch (error) {
    console.error("Failed to open or initialize database:", error);
    throw error;
  }
}

// Enrolls a new personnel, encrypting biometric features
export async function enrollPersonnel(personnel: Personnel): Promise<void> {
  const db = await getDatabase();
  const masterKey = await getOrCreateMasterKey();

  const nameEnc = encryptAES256(personnel.name, masterKey);
  const roleEnc = encryptAES256(personnel.role, masterKey);
  const deptEnc = encryptAES256(personnel.department, masterKey);
  const embeddingEnc = encryptAES256(JSON.stringify(personnel.faceEmbedding), masterKey);

  await db.executeSql(
    `INSERT OR REPLACE INTO enrolled_personnel 
     (id, name_enc, role_enc, department_enc, face_embedding_enc, created_at) 
     VALUES (?, ?, ?, ?, ?, ?);`,
    [personnel.id, nameEnc, roleEnc, deptEnc, embeddingEnc, personnel.createdAt]
  );
}

// Retrieves all enrolled personnel and decrypts their data
export async function getEnrolledPersonnelList(): Promise<Personnel[]> {
  const db = await getDatabase();
  const masterKey = await getOrCreateMasterKey();
  
  const [results] = await db.executeSql("SELECT * FROM enrolled_personnel;");
  const list: Personnel[] = [];

  for (let i = 0; i < results.rows.length; i++) {
    const row = results.rows.item(i);
    try {
      const name = decryptAES256(row.name_enc, masterKey);
      const role = decryptAES256(row.role_enc, masterKey);
      const department = decryptAES256(row.department_enc, masterKey);
      const embeddingStr = decryptAES256(row.face_embedding_enc, masterKey);
      const faceEmbedding = JSON.parse(embeddingStr) as number[];

      list.push({
        id: row.id,
        name,
        role,
        department,
        faceEmbedding,
        createdAt: row.created_at
      });
    } catch (e) {
      console.error(`Failed to decrypt personnel record id ${row.id}:`, e);
    }
  }

  return list;
}

// Logs an attendance verification event with local verification checksum signing
export async function logAttendance(
  personnelId: string, 
  livenessStatus: number, 
  confidenceScore: number
): Promise<AttendanceLog> {
  const db = await getDatabase();
  const masterKey = await getOrCreateMasterKey();
  
  const id = 'log_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now();
  const authTimestamp = Date.now();
  
  // Create cryptographic HMAC of the record properties to prevent SQL database tampering
  const payloadString = `${personnelId}:${authTimestamp}:${livenessStatus}:${confidenceScore.toFixed(4)}`;
  const signedChecksum = hmacSha256(masterKey, payloadString);

  await db.executeSql(
    `INSERT INTO offline_attendance_log 
     (id, personnel_id, auth_timestamp, liveness_status, confidence_score, signed_checksum, sync_state) 
     VALUES (?, ?, ?, ?, ?, ?, 0);`,
    [id, personnelId, authTimestamp, livenessStatus, confidenceScore, signedChecksum]
  );

  return {
    id,
    personnelId,
    authTimestamp,
    livenessStatus,
    confidenceScore,
    signedChecksum,
    syncState: 0
  };
}

// Retrieves all offline attendance logs
export async function getAttendanceLogs(): Promise<AttendanceLog[]> {
  const db = await getDatabase();
  const [results] = await db.executeSql("SELECT * FROM offline_attendance_log ORDER BY auth_timestamp DESC;");
  const list: AttendanceLog[] = [];

  for (let i = 0; i < results.rows.length; i++) {
    const row = results.rows.item(i);
    list.push({
      id: row.id,
      personnelId: row.personnel_id,
      authTimestamp: row.auth_timestamp,
      livenessStatus: row.liveness_status,
      confidenceScore: row.confidence_score,
      signedChecksum: row.signed_checksum,
      syncState: row.sync_state
    });
  }
  return list;
}

// Updates sync status of specified logs
export async function markLogsAsSynced(logIds: string[]): Promise<void> {
  const db = await getDatabase();
  if (logIds.length === 0) return;

  const placeholders = logIds.map(() => '?').join(',');
  await db.executeSql(
    `UPDATE offline_attendance_log SET sync_state = 1 WHERE id IN (${placeholders});`,
    logIds
  );
}

// Securely purges (overwrites blocks before deleting) logs that have been synced
export async function purgeSyncedLogs(): Promise<number> {
  const db = await getDatabase();
  
  // Find which logs are synced
  const [results] = await db.executeSql("SELECT id FROM offline_attendance_log WHERE sync_state = 1;");
  const syncedIds: string[] = [];
  
  for (let i = 0; i < results.rows.length; i++) {
    syncedIds.push(results.rows.item(i).id);
  }

  if (syncedIds.length === 0) {
    return 0;
  }

  // 1. Secure Overwrite (Zeroing or Randomizing the DB entries to prevent flash storage forensics recovery)
  const placeholders = syncedIds.map(() => '?').join(',');
  
  // Overwrite records with garbage/random bits
  const dummyChecksum = "0000000000000000000000000000000000000000000000000000000000000000";
  await db.executeSql(
    `UPDATE offline_attendance_log 
     SET personnel_id = 'DELETED_PURGED', 
         auth_timestamp = 0, 
         liveness_status = 0, 
         confidence_score = 0.0, 
         signed_checksum = '${dummyChecksum}' 
     WHERE id IN (${placeholders});`,
    syncedIds
  );

  // 2. Perform Delete
  await db.executeSql(
    `DELETE FROM offline_attendance_log WHERE id IN (${placeholders});`,
    syncedIds
  );

  // 3. VACUUM the database to rebuild the database file, overwriting the deleted pages on disk
  await db.executeSql("VACUUM;");

  return syncedIds.length;
}

// Seeder function to populate initial test data (mock profiles)
async function seedDatabaseIfEmpty() {
  if (!dbInstance) return;

  const [results] = await dbInstance.executeSql("SELECT COUNT(*) as count FROM enrolled_personnel;");
  const count = results.rows.item(0).count;

  if (count > 0) {
    console.log("Personnel database already seeded.");
    return;
  }

  console.log("Seeding database with mock personnel profiles...");

  // Generate mock 512-dimensional embeddings for 3 mock NHAI personnel
  // In a real scenario, this is filled upon registration
  const generateMockEmbedding = (seed: number) => {
    const embedding = [];
    for (let i = 0; i < 512; i++) {
      // Generate deterministic floats normalized around 0
      embedding.push(Math.sin(seed + i) * 0.04);
    }
    return embedding;
  };

  const mockUsers: Personnel[] = [
    {
      id: "NHAI_101",
      name: "Amit Sharma",
      role: "Site Engineer",
      department: "National Highway Development",
      faceEmbedding: generateMockEmbedding(1),
      createdAt: Date.now() - 10 * 24 * 60 * 60 * 1000 // 10 days ago
    },
    {
      id: "NHAI_102",
      name: "Priyanka Patel",
      role: "Quality Assurance Inspector",
      department: "Technical Audits",
      faceEmbedding: generateMockEmbedding(2),
      createdAt: Date.now() - 5 * 24 * 60 * 60 * 1000
    },
    {
      id: "NHAI_103",
      name: "Rajesh Kumar",
      role: "Safety Supervisor",
      department: "Operations & Safety",
      faceEmbedding: generateMockEmbedding(3),
      createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000
    }
  ];

  for (const user of mockUsers) {
    await enrollPersonnel(user);
    console.log(`Seeded mock personnel: ${user.name} (ID: ${user.id})`);
  }
  
  // Seed a couple of mock attendance logs as well
  const [logCheck] = await dbInstance.executeSql("SELECT COUNT(*) as count FROM offline_attendance_log;");
  if (logCheck.rows.item(0).count === 0) {
    await logAttendance("NHAI_101", 2, 0.88);
    await logAttendance("NHAI_102", 2, 0.91);
    console.log("Seeded mock attendance logs.");
  }
}
