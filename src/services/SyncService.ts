import { getAttendanceLogs, markLogsAsSynced, purgeSyncedLogs, AttendanceLog } from '../database/database';
import { getOrCreateMasterKey, encryptAES256 } from '../utils/crypto';

export interface SyncStatus {
  success: boolean;
  syncedCount: number;
  purgedCount: number;
  message: string;
}

class SyncService {
  private mockAwsEndpoint = "https://api.nhai.gov.in/v1/sync-attendance";
  private isSyncing = false;

  // Synthesizes and encrypts logs, transmits them to AWS, and secure-purges local files
  public async syncOfflineData(): Promise<SyncStatus> {
    if (this.isSyncing) {
      return { success: false, syncedCount: 0, purgedCount: 0, message: "Sync is already in progress." };
    }

    this.isSyncing = true;
    try {
      // 1. Fetch all local attendance logs
      const allLogs = await getAttendanceLogs();
      const unsyncedLogs = allLogs.filter(log => log.syncState === 0);

      if (unsyncedLogs.length === 0) {
        return {
          success: true,
          syncedCount: 0,
          purgedCount: 0,
          message: "All records are already synced. No data to process."
        };
      }

      console.log(`SyncService: Found ${unsyncedLogs.length} unsynced attendance logs.`);

      // 2. Package and encrypt the payload for AWS transmission
      const masterKey = await getOrCreateMasterKey();
      const rawPayload = JSON.stringify({
        device_id: "DEVICE_NHAI_MUMBAI_09",
        sync_timestamp: Date.now(),
        records: unsyncedLogs.map(log => ({
          record_id: log.id,
          personnel_id: log.personnelId,
          timestamp: log.authTimestamp,
          liveness: log.livenessStatus,
          score: log.confidenceScore,
          signature: log.signedChecksum
        }))
      });

      // Encrypt the entire payload with AES-256 to ensure data transit security
      const encryptedPayload = encryptAES256(rawPayload, masterKey);

      // 3. Perform network call (Simulating AWS REST API Gateway ingestion)
      console.log(`SyncService: Transmitting encrypted payload of ${unsyncedLogs.length} logs to AWS...`);
      await this.simulateNetworkCall(encryptedPayload);

      // 4. Mark records as synced in local SQLite database
      const logIds = unsyncedLogs.map(log => log.id);
      await markLogsAsSynced(logIds);
      console.log(`SyncService: Successfully marked ${logIds.length} logs as synced.`);

      // 5. Execute secure purge protocol (overwrite and vacuum SQLite files)
      console.log("SyncService: Initiating secure purge protocol...");
      const purgedCount = await purgeSyncedLogs();
      console.log(`SyncService: Securely overwritten and purged ${purgedCount} log blocks from physical storage.`);

      this.isSyncing = false;
      return {
        success: true,
        syncedCount: unsyncedLogs.length,
        purgedCount,
        message: `Synced ${unsyncedLogs.length} logs and securely purged local storage.`
      };

    } catch (error) {
      console.error("SyncService: Synchronization failed:", error);
      this.isSyncing = false;
      return {
        success: false,
        syncedCount: 0,
        purgedCount: 0,
        message: `Sync failed: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }

  // Simulates a network call to AWS API Gateway with artificial latency
  private simulateNetworkCall(payload: string): Promise<void> {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        // In a real implementation:
        // fetch(this.mockAwsEndpoint, {
        //   method: 'POST',
        //   headers: { 'Content-Type': 'application/octet-stream' },
        //   body: payload
        // }).then(...)
        
        // Simulating a successful sync transaction response
        resolve();
      }, 1500); // 1.5 seconds latency
    });
  }
}

export const syncService = new SyncService();
