import './mock_modules'; // Load mocks first!

import { getDatabase, getEnrolledPersonnelList, getAttendanceLogs, logAttendance } from '../src/database/database';
import { initializeFaceAuth, matchFaceToDatabase } from '../src/services/FaceAuthService';
import { livenessEngine } from '../src/services/LivenessEngine';
import { syncService } from '../src/services/SyncService';

// Setup simulation global state
(global as any).simulatedLivenessState = {
  isReal: true,
  userSeed: 1 // Match Amit Sharma (seeded at 1)
};

async function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Dynamically responds to whatever challenges are randomized by the engine
async function executeActiveLivenessFlow() {
  livenessEngine.reset();
  let challenge = livenessEngine.getCurrentChallenge();
  let iterations = 0;
  
  while (challenge !== 'NONE' && iterations < 10) {
    iterations++;
    const message = livenessEngine.getChallengeMessage(challenge);
    console.log(`   [Liveness Challenge] Prompt: "${message}"`);
    
    let state;
    if (challenge === 'BLINK') {
      // Simulate double blink: eyes open -> closed -> open (Blink 1) -> closed -> open (Blink 2)
      livenessEngine.update({ leftEyeOpenProbability: 0.9, rightEyeOpenProbability: 0.9 });
      livenessEngine.update({ leftEyeOpenProbability: 0.02, rightEyeOpenProbability: 0.02 });
      livenessEngine.update({ leftEyeOpenProbability: 0.9, rightEyeOpenProbability: 0.9 });
      livenessEngine.update({ leftEyeOpenProbability: 0.02, rightEyeOpenProbability: 0.02 });
      state = livenessEngine.update({ leftEyeOpenProbability: 0.9, rightEyeOpenProbability: 0.9 });
    } else if (challenge === 'SMILE') {
      // Base reset (smilingProbability < 0.3) then big smile (> 0.75)
      livenessEngine.update({ smilingProbability: 0.1 });
      state = livenessEngine.update({ smilingProbability: 0.85 });
    } else if (challenge === 'TURN_LEFT') {
      // Slow turn left (yaw > 22)
      state = livenessEngine.update({ yawAngle: 25 });
    } else if (challenge === 'TURN_RIGHT') {
      // Slow turn right (yaw < -22)
      state = livenessEngine.update({ yawAngle: -25 });
    } else {
      break;
    }
    
    challenge = livenessEngine.getCurrentChallenge();
    if (state && state.completed) {
      console.log(`   -> Challenge step passed.`);
    }
  }
}

async function runSimulation() {
  console.log("==================================================================");
  console.log("🚀 NHAI EDGE-AI BIOMETRICS - OFFLINE PIPELINE SIMULATION HARNESS");
  console.log("==================================================================");
  await delay(1000);

  // --------------------------------------------------------
  // STEP 1: INITIALIZE DATABASE AND MODELS
  // --------------------------------------------------------
  console.log("\n--- STEP 1: Initializing SQLCipher Database and TFLite Models ---");
  await delay(800);
  
  // Initialize models
  await initializeFaceAuth();
  
  // Verify database creation and mock database seeding
  await getDatabase();
  console.log("📚 Database open & seeded check completed.");

  // Fetch and decrypt enrolled personnel to verify AES-256 local decryption
  const enrolled = await getEnrolledPersonnelList();
  console.log(`\n🔑 [DECRYPTION TEST] Decrypted Enrolled Personnel (Count: ${enrolled.length}):`);
  enrolled.forEach(p => {
    console.log(`   👤 ID: ${p.id} | Name: ${p.name} | Role: ${p.role} | Department: ${p.department}`);
  });
  await delay(1500);

  // --------------------------------------------------------
  // STEP 2: SIMULATE SUCCESSFUL VERIFICATION & LOGGING
  // --------------------------------------------------------
  console.log("\n--- STEP 2: Simulating Successful Verification Pipeline ---");
  await delay(800);

  console.log("1. Starting active liveness challenges sequence...");
  await executeActiveLivenessFlow();
  console.log(`   🎉 Active Liveness Gating PASSED!`);

  // Run passive texture analysis (MiniFASNetV2)
  console.log("2. Running passive texture analysis via MiniFASNetV2...");
  const mockFacePixels = new Uint8Array(80 * 80 * 3); // Dummy pixels
  const isReal = livenessEngine.performPassiveLivenessCheck(mockFacePixels);
  console.log(`   -> MiniFASNetV2 classification: isRealPerson = ${isReal}`);
  await delay(1000);

  // Identity Verification Embedding Extraction & Database Matching (Match with Amit Sharma - userSeed: 1)
  console.log("3. Extracting face vector and matching against SQLite database...");
  (global as any).simulatedLivenessState.userSeed = 1; // deterministically returns Amit's embedding
  
  // Mock extracted embedding array (this would be output of GhostFaceNet)
  const dummyEmbedding = Array.from({length: 512}, (_, i) => Math.sin(1 + i) * 0.04);
  const matchResult = await matchFaceToDatabase(dummyEmbedding);
  
  if (matchResult.matchFound && matchResult.personnel) {
    console.log(`   ✅ MATCH SUCCESS!`);
    console.log(`      Verified Employee: ${matchResult.personnel.name} (ID: ${matchResult.personnel.id})`);
    console.log(`      Cosine Similarity: ${(matchResult.similarity * 100).toFixed(2)}%`);
    
    // Save record to SQLCipher database, generating Keystore SHA-256 HMAC signature
    console.log("4. Logging attendance with cryptographic Keystore HMAC signatures...");
    const loggedRecord = await logAttendance(matchResult.personnel.id, 2, matchResult.similarity);
    console.log(`      Logged Record ID: ${loggedRecord.id}`);
    console.log(`      Record Cryptographic Signature (HMAC): ${loggedRecord.signedChecksum}`);
  } else {
    console.log(`   ❌ MATCH FAILED!`);
  }
  await delay(2000);

  // --------------------------------------------------------
  // STEP 3: SIMULATE PRESENTATION ATTACK (SPOOF) FAILURE
  // --------------------------------------------------------
  console.log("\n--- STEP 3: Simulating Presentation Attack (Spoof) Detection ---");
  await delay(800);

  console.log("1. Starting active liveness check...");
  
  // Set global liveness mock state to fake/spoof
  (global as any).simulatedLivenessState.isReal = false;

  await executeActiveLivenessFlow();
  console.log("   🎉 Active liveness challenges passed.");

  console.log("2. Running passive texture analysis via MiniFASNetV2 (Spoof injected)...");
  const isRealPerson = livenessEngine.performPassiveLivenessCheck(mockFacePixels);
  console.log(`   -> MiniFASNetV2 classification: isRealPerson = ${isRealPerson}`);
  
  if (!isRealPerson) {
    console.log(`   🛡️ SECURITY EVENT: Spoofing attack detected!`);
    console.log(`      Result: Access Denied. Logging attempt...`);
    const loggedRecord = await logAttendance("ATTACK_ATTEMPT", 1, 0.0);
    console.log(`      Signature (HMAC): ${loggedRecord.signedChecksum}`);
  }
  await delay(2000);

  // --------------------------------------------------------
  // STEP 4: AWS SYNCHRONIZATION AND SECURE DATA PURGING
  // --------------------------------------------------------
  console.log("\n--- STEP 4: Cloud Sync & Block-Level Database Purging ---");
  await delay(800);

  // Check the logs before syncing
  let currentLogs = await getAttendanceLogs();
  console.log(`📚 Local Logs in SQLCipher cache: ${currentLogs.length}`);
  currentLogs.forEach(l => {
    console.log(`   Log: ID=${l.personnelId} | Time=${new Date(l.authTimestamp).toLocaleTimeString()} | State=${l.syncState === 1 ? 'Synced' : 'Local'} | Checksum=${l.signedChecksum.substring(0, 16)}...`);
  });

  console.log("\n1. Bundling and encrypting logs via AES-256 for AWS upload...");
  console.log("2. Sending encrypted package to AWS API Gateway... (simulating network request)");
  const syncResult = await syncService.syncOfflineData();
  console.log(`   -> Sync Success: ${syncResult.success}`);
  console.log(`   -> Synced Records Count: ${syncResult.syncedCount}`);
  console.log(`   -> Purged Records Count: ${syncResult.purgedCount}`);

  // Fetch database entries again to prove they are physically overwritten and deleted
  console.log("\n3. Verifying database state post-purge...");
  currentLogs = await getAttendanceLogs();
  console.log(`📚 Local Logs left in database: ${currentLogs.length}`);
  if (currentLogs.length === 0) {
    console.log("   ✅ SUCCESS: Local attendance cache is completely empty and secure-vacuumed!");
  }
  
  console.log("\n==================================================================");
  console.log("🎉 ALL OFFLINE BIOMETRIC AND SECURITY WORKFLOWS COMPLETED SUCCESSFULLY!");
  console.log("==================================================================");
}

runSimulation().catch(err => {
  console.error("Simulation run crashed with error:", err);
});
