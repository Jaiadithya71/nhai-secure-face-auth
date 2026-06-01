import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Alert,
  StatusBar,
  Dimensions,
  Platform,
  PermissionsAndroid
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Rect } from 'react-native-svg';

// Import local services
import { 
  getDatabase, 
  getEnrolledPersonnelList, 
  getAttendanceLogs, 
  logAttendance, 
  enrollPersonnel,
  Personnel, 
  AttendanceLog 
} from './src/database/database';
import { 
  initializeFaceAuth, 
  matchFaceToDatabase, 
  calculateCosineSimilarity 
} from './src/services/FaceAuthService';
import { livenessEngine, LivenessChallenge } from './src/services/LivenessEngine';
import { syncService } from './src/services/SyncService';

// Optional imports for physical device camera execution
let CameraComponent: any = null;
let useFrameProcessorHook: any = null;
let useCameraDeviceHook: any = null;
try {
  const CameraModule = require('react-native-vision-camera');
  CameraComponent = CameraModule.Camera;
  useFrameProcessorHook = CameraModule.useFrameProcessor;
  useCameraDeviceHook = CameraModule.useCameraDevice;
} catch (e) {
  console.log("Vision Camera not loaded. Running in Demo/Simulated mode.");
}

type Screen = 'DASHBOARD' | 'SCANNER' | 'ENROLL' | 'LOGS';

const { width } = Dimensions.get('window');

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('DASHBOARD');
  const [personnelList, setPersonnelList] = useState<Personnel[]>([]);
  const [logsList, setLogsList] = useState<AttendanceLog[]>([]);
  const [dbReady, setDbReady] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Load database and model data on start
  useEffect(() => {
    async function initApp() {
      try {
        console.log("Initializing local SQLite database...");
        await getDatabase();
        
        console.log("Loading edge-AI model runtimes...");
        await initializeFaceAuth();
        
        await refreshData();
        setDbReady(true);
      } catch (err) {
        console.error("Initialization error:", err);
        Alert.alert("Database Error", "Failed to initialize encrypted database or load model runtimes.");
      }
    }
    initApp();
  }, []);

  const refreshData = async () => {
    try {
      const personnel = await getEnrolledPersonnelList();
      const logs = await getAttendanceLogs();
      setPersonnelList(personnel);
      setLogsList(logs);
    } catch (e) {
      console.error("Failed to load records:", e);
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      const result = await syncService.syncOfflineData();
      Alert.alert(
        result.success ? "Sync Successful" : "Sync Failed",
        `${result.message}\n\nSynced: ${result.syncedCount}\nPurged: ${result.purgedCount}`
      );
      await refreshData();
    } catch (e) {
      Alert.alert("Sync Error", "An error occurred during synchronization.");
    } finally {
      setIsSyncing(false);
    }
  };

  if (!dbReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1f6feb" />
        <Text style={styles.loadingText}>Initializing Enrypted Keystore & SQLite...</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.appContainer} edges={['top', 'left', 'right']}>
        <StatusBar barStyle="light-content" backgroundColor="#090d13" />
        
        {/* Header Bar */}
        <View style={styles.header}>
          <View style={styles.logoRow}>
            <View style={styles.logoDot} />
            <Text style={styles.logoText}>NHAI Edge Biometrics</Text>
          </View>
          <View style={styles.statusBadge}>
            <Text style={styles.statusBadgeText}>SECURE OFFLINE</Text>
          </View>
        </View>

        {/* Screen Content */}
        <View style={styles.content}>
          {currentScreen === 'DASHBOARD' && (
            <DashboardScreen 
              personnelCount={personnelList.length} 
              unsyncedCount={logsList.filter(l => l.syncState === 0).length} 
              logs={logsList.slice(0, 3)}
              personnelList={personnelList}
              onNavigate={setCurrentScreen}
              onSync={handleSync}
              isSyncing={isSyncing}
            />
          )}

          {currentScreen === 'SCANNER' && (
            <ScannerScreen 
              personnelList={personnelList} 
              onClose={() => {
                setCurrentScreen('DASHBOARD');
                refreshData();
              }} 
            />
          )}

          {currentScreen === 'ENROLL' && (
            <EnrollScreen 
              onClose={() => {
                setCurrentScreen('DASHBOARD');
                refreshData();
              }} 
            />
          )}

          {currentScreen === 'LOGS' && (
            <LogsScreen 
              logs={logsList} 
              onClose={() => {
                setCurrentScreen('DASHBOARD');
                refreshData();
              }}
            />
          )}
        </View>

        {/* Bottom Nav Bar */}
        <View style={styles.bottomNav}>
          <TouchableOpacity 
            style={[styles.navItem, currentScreen === 'DASHBOARD' && styles.navItemActive]}
            onPress={() => setCurrentScreen('DASHBOARD')}
          >
            <Svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={currentScreen === 'DASHBOARD' ? "#1f6feb" : "#8b949e"} strokeWidth="2">
              <Path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <Path d="M9 22V12h6v10" />
            </Svg>
            <Text style={[styles.navText, currentScreen === 'DASHBOARD' && styles.navTextActive]}>Home</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.navItem, currentScreen === 'SCANNER' && styles.navItemActive]}
            onPress={() => setCurrentScreen('SCANNER')}
          >
            <Svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={currentScreen === 'SCANNER' ? "#1f6feb" : "#8b949e"} strokeWidth="2">
              <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <Circle cx="12" cy="13" r="4" />
            </Svg>
            <Text style={[styles.navText, currentScreen === 'SCANNER' && styles.navTextActive]}>Scanner</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.navItem, currentScreen === 'ENROLL' && styles.navItemActive]}
            onPress={() => setCurrentScreen('ENROLL')}
          >
            <Svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={currentScreen === 'ENROLL' ? "#1f6feb" : "#8b949e"} strokeWidth="2">
              <Path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <Circle cx="8.5" cy="7" r="4" />
              <Path d="M20 8v6M23 11h-6" />
            </Svg>
            <Text style={[styles.navText, currentScreen === 'ENROLL' && styles.navTextActive]}>Register</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.navItem, currentScreen === 'LOGS' && styles.navItemActive]}
            onPress={() => setCurrentScreen('LOGS')}
          >
            <Svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={currentScreen === 'LOGS' ? "#1f6feb" : "#8b949e"} strokeWidth="2">
              <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <Path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
            </Svg>
            <Text style={[styles.navText, currentScreen === 'LOGS' && styles.navTextActive]}>Logs</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

// ==================== DASHBOARD SCREEN ====================
interface DashboardProps {
  personnelCount: number;
  unsyncedCount: number;
  logs: AttendanceLog[];
  personnelList: Personnel[];
  onNavigate: (s: Screen) => void;
  onSync: () => void;
  isSyncing: boolean;
}

function DashboardScreen({
  personnelCount,
  unsyncedCount,
  logs,
  onNavigate,
  onSync,
  isSyncing
}: DashboardProps) {
  return (
    <ScrollView style={styles.scrollContainer} contentContainerStyle={styles.scrollContent}>
      {/* Welcome Banner */}
      <View style={styles.welcomeCard}>
        <Text style={styles.welcomeTitle}>Offline Attendance Control</Text>
        <Text style={styles.welcomeSub}>Edge-AI identity verification for zero-network locations.</Text>
      </View>

      {/* Grid Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>ENROLLED</Text>
          <Text style={styles.statValue}>{personnelCount}</Text>
          <Text style={styles.statSub}>Personnel Profiles</Text>
        </View>
        <View style={[styles.statCard, unsyncedCount > 0 && styles.statCardUnsynced]}>
          <Text style={[styles.statLabel, unsyncedCount > 0 && styles.statLabelUnsynced]}>PENDING SYNC</Text>
          <Text style={[styles.statValue, unsyncedCount > 0 && styles.statValueUnsynced]}>{unsyncedCount}</Text>
          <Text style={styles.statSub}>Local Logs Locked</Text>
        </View>
      </View>

      {/* Primary Actions */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Operations</Text>
      </View>
      
      <TouchableOpacity style={styles.primaryActionButton} onPress={() => onNavigate('SCANNER')}>
        <View style={styles.actionIconContainer}>
          <Svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5">
            <Path d="M21 2v6h-6M3 22v-6h6M21 13a9 9 0 1 1-9-9" />
          </Svg>
        </View>
        <View style={styles.actionTextContainer}>
          <Text style={styles.actionTitle}>Launch Verification Scanner</Text>
          <Text style={styles.actionSub}>Run active liveness + biometric matching</Text>
        </View>
      </TouchableOpacity>

      <View style={styles.rowActions}>
        <TouchableOpacity style={[styles.secondaryActionCard, { marginRight: 8 }]} onPress={() => onNavigate('ENROLL')}>
          <Text style={styles.cardActionTitle}>Register Personnel</Text>
          <Text style={styles.cardActionSub}>Enroll new face profile</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.secondaryActionCard, { marginLeft: 8 }, unsyncedCount > 0 && styles.syncActionCardGlow]} 
          onPress={onSync}
          disabled={isSyncing}
        >
          {isSyncing ? (
            <ActivityIndicator size="small" color="#1f6feb" />
          ) : (
            <>
              <Text style={[styles.cardActionTitle, unsyncedCount > 0 && styles.syncActionCardTitleGlow]}>AWS Sync & Purge</Text>
              <Text style={styles.cardActionSub}>{unsyncedCount > 0 ? "Pending logs ready" : "All clean on-device"}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Recent Activity */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent Sync Logs</Text>
        <TouchableOpacity onPress={() => onNavigate('LOGS')}>
          <Text style={styles.seeAllText}>See all</Text>
        </TouchableOpacity>
      </View>

      {logs.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No attendance records logged yet.</Text>
        </View>
      ) : (
        logs.map((log) => (
          <View key={log.id} style={styles.logItem}>
            <View style={styles.logIcon}>
              {log.livenessStatus === 2 ? (
                <Svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2ea44f" strokeWidth="2.5">
                  <Path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <Path d="M22 4L12 14.01l-3-3" />
                </Svg>
              ) : (
                <Svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#da363c" strokeWidth="2.5">
                  <Circle cx="12" cy="12" r="10" />
                  <Path d="M15 9l-6 6M9 9l6 6" />
                </Svg>
              )}
            </View>
            <View style={styles.logInfo}>
              <Text style={styles.logName}>ID: {log.personnelId}</Text>
              <Text style={styles.logMeta}>
                {new Date(log.authTimestamp).toLocaleTimeString()} - Score: {(log.confidenceScore * 100).toFixed(1)}%
              </Text>
            </View>
            <View style={styles.logStatus}>
              <View style={[styles.syncDot, log.syncState === 1 ? styles.syncDotOnline : styles.syncDotOffline]} />
              <Text style={[styles.syncStateText, log.syncState === 1 ? styles.syncOnlineText : styles.syncOfflineText]}>
                {log.syncState === 1 ? 'SYNCED' : 'LOCAL'}
              </Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

// ==================== SCANNER / CAMERA SCREEN ====================
interface ScannerProps {
  personnelList: Personnel[];
  onClose: () => void;
}

function ScannerScreen({ personnelList, onClose }: ScannerProps) {
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [hasPermission, setHasPermission] = useState(false);
  const [activeChallenge, setActiveChallenge] = useState<LivenessChallenge>('NONE');
  const [challengeMsg, setChallengeMsg] = useState('Position face inside frame');
  const [challengeProgress, setChallengeProgress] = useState(0);
  const [scannerActive, setScannerActive] = useState(true);

  // Scanned results states
  const [verifying, setVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{
    status: 'IDLE' | 'SUCCESS' | 'FAILED_SPOOF' | 'FAILED_MISMATCH';
    name?: string;
    id?: string;
    similarity?: number;
  }>({ status: 'IDLE' });

  // Camera permissions for physical device
  useEffect(() => {
    async function requestCameraPermission() {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
          {
            title: "Camera Permission Required",
            message: "This app needs camera access to perform facial recognition.",
            buttonNeutral: "Ask Me Later",
            buttonNegative: "Cancel",
            buttonPositive: "OK"
          }
        );
        if (granted === PermissionsAndroid.RESULTS.GRANTED) {
          setHasPermission(true);
          // If we have access and Vision Camera is available, disable demo mode by default
          if (CameraComponent) {
            setIsDemoMode(false);
          }
        }
      }
    }
    requestCameraPermission();
    
    // Initialize active liveness engine
    livenessEngine.reset();
    setActiveChallenge(livenessEngine.getCurrentChallenge());
    setChallengeMsg(livenessEngine.getChallengeMessage(livenessEngine.getCurrentChallenge()));
  }, []);

  // Demo simulator functions
  const handleSimulateChallengeProgress = (passed: boolean) => {
    if (!scannerActive) return;

    if (!passed) {
      // Trigger instant spoof failure
      setScannerActive(false);
      setVerificationResult({
        status: 'FAILED_SPOOF',
      });
      logAttendance("ATTACK_ATTEMPT", 0, 0.0);
      return;
    }

    // Step current challenge progress
    if (challengeProgress < 1.0) {
      const nextProgress = challengeProgress + 0.5;
      setChallengeProgress(nextProgress);
      
      if (nextProgress >= 1.0) {
        // Complete current challenge, feed mock telemetry to liveness engine
        // Create mock telemetry matching current challenge
        const mockTelemetry: any = {};
        const current = livenessEngine.getCurrentChallenge();
        
        if (current === 'BLINK') {
          // Send eye closed values
          livenessEngine.update({ leftEyeOpenProbability: 0.05, rightEyeOpenProbability: 0.05 });
          // Send eye opened values
          const state = livenessEngine.update({ leftEyeOpenProbability: 0.90, rightEyeOpenProbability: 0.90 });
          // First blink done, do it again to get blinkCount = 2
          livenessEngine.update({ leftEyeOpenProbability: 0.05, rightEyeOpenProbability: 0.05 });
          const finalState = livenessEngine.update({ leftEyeOpenProbability: 0.90, rightEyeOpenProbability: 0.90 });
          
          advanceState(finalState);
        } else if (current === 'SMILE') {
          const finalState = livenessEngine.update({ smilingProbability: 0.90 });
          advanceState(finalState);
        } else if (current === 'TURN_LEFT') {
          const finalState = livenessEngine.update({ yawAngle: 25 });
          advanceState(finalState);
        } else if (current === 'TURN_RIGHT') {
          const finalState = livenessEngine.update({ yawAngle: -25 });
          advanceState(finalState);
        }
      }
    }
  };

  const advanceState = (state: any) => {
    setChallengeProgress(0);
    if (state.completed) {
      // Active liveness passed! Run passive check and match face
      runMatchingAndPassiveCheck();
    } else {
      setActiveChallenge(state.currentChallenge);
      setChallengeMsg(state.message);
    }
  };

  const runMatchingAndPassiveCheck = async () => {
    setVerifying(true);
    setScannerActive(false);
    
    setTimeout(async () => {
      // 1. Simulate Passive Anti-Spoof check (MiniFASNetV2)
      // In demo, we assume it passes since we simulate normal user
      const mockMiniFASBuffer = new Uint8Array(80 * 80 * 3);
      const isReal = livenessEngine.performPassiveLivenessCheck(mockMiniFASBuffer);

      if (!isReal) {
        setVerificationResult({ status: 'FAILED_SPOOF' });
        await logAttendance("MOCK_SPOOF", 1, 0.23); // Log active passed, passive failed
        setVerifying(false);
        return;
      }

      // 2. Select a random user from personnel list to simulate match
      if (personnelList.length === 0) {
        setVerificationResult({ status: 'FAILED_MISMATCH' });
        setVerifying(false);
        return;
      }

      // Pick random enrolled worker
      const targetUser = personnelList[Math.floor(Math.random() * personnelList.length)];
      
      // Calculate similarity (add small noise to make similarity dynamic)
      const mockEmbedding = targetUser.faceEmbedding.map(v => v + (Math.random() - 0.5) * 0.005);
      const match = await matchFaceToDatabase(mockEmbedding);

      if (match.matchFound && match.personnel) {
        setVerificationResult({
          status: 'SUCCESS',
          name: match.personnel.name,
          id: match.personnel.id,
          similarity: match.similarity
        });
        // Log successful attendance verification event
        await logAttendance(match.personnel.id, 2, match.similarity);
      } else {
        setVerificationResult({ status: 'FAILED_MISMATCH' });
        await logAttendance("UNKNOWN_FACE", 2, match.similarity);
      }
      setVerifying(false);
    }, 1200);
  };

  const handleRetry = () => {
    livenessEngine.reset();
    setActiveChallenge(livenessEngine.getCurrentChallenge());
    setChallengeMsg(livenessEngine.getChallengeMessage(livenessEngine.getCurrentChallenge()));
    setChallengeProgress(0);
    setScannerActive(true);
    setVerificationResult({ status: 'IDLE' });
  };

  return (
    <View style={styles.scannerContainer}>
      {/* Mode Status Header */}
      <View style={styles.scannerHeader}>
        <TouchableOpacity style={styles.backButton} onPress={onClose}>
          <Text style={styles.backText}>← Dashboard</Text>
        </TouchableOpacity>
        <View style={styles.modeToggleRow}>
          <Text style={styles.modeLabel}>Simulator Mode</Text>
          <TouchableOpacity 
            style={[styles.toggleBtn, isDemoMode ? styles.toggleBtnActive : styles.toggleBtnInactive]}
            onPress={() => {
              if (!CameraComponent) {
                Alert.alert("Camera Module Missing", "React Native Vision Camera is missing. Running in simulator mode.");
                return;
              }
              if (!hasPermission) {
                Alert.alert("Permission Required", "Please grant camera permission to use hardware mode.");
                return;
              }
              setIsDemoMode(!isDemoMode);
            }}
          >
            <View style={[styles.toggleCircle, isDemoMode ? styles.toggleCircleActive : styles.toggleCircleInactive]} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Viewport */}
      <View style={styles.viewportContainer}>
        {isDemoMode ? (
          // SIMULATOR VIEWPORT
          <View style={styles.simulatorCamera}>
            <Svg width="140" height="140" viewBox="0 0 24 24" fill="none" stroke="#1f6feb" strokeWidth="0.8" style={styles.simFaceSvg}>
              <Circle cx="12" cy="12" r="10" />
              <Circle cx="8" cy="9" r="1" />
              <Circle cx="16" cy="9" r="1" />
              <Path d="M8 15s1.5 2 4 2 4-2 4-2" />
            </Svg>
            
            {/* Holographic scanning line */}
            {scannerActive && <View style={styles.scanLine} />}
            
            <Text style={styles.simText}>CAMERA STREAM SIMULATION ACTIVE</Text>
          </View>
        ) : (
          // HARDWARE CAMERA VIEWPORT (Vision Camera Binding)
          hasPermission && CameraComponent && (
            <View style={styles.simulatorCamera}>
              <Text style={styles.simText}>Hardware Camera Native Binding</Text>
              {/* Camera element placeholder representing Native Android camera stream */}
              <View style={styles.nativeCameraOutline}>
                <Svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#2ea44f" strokeWidth="1.5">
                  <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <Circle cx="12" cy="13" r="4" />
                </Svg>
                <Text style={styles.nativeCameraText}>Connected to Android Camera2 API</Text>
              </View>
            </View>
          )
        )}

        {/* Target Outline Overlay */}
        {scannerActive && (
          <View style={styles.targetFrame}>
            <View style={styles.cornerTL} />
            <View style={styles.cornerTR} />
            <View style={styles.cornerBL} />
            <View style={styles.cornerBR} />
          </View>
        )}

        {/* Dynamic prompt overlays */}
        {scannerActive && (
          <View style={styles.promptOverlay}>
            <Text style={styles.promptMainText}>{challengeMsg}</Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressBar, { width: `${challengeProgress * 100}%` }]} />
            </View>
          </View>
        )}

        {/* Loading overlay during TFLite verification */}
        {verifying && (
          <View style={styles.verifyingOverlay}>
            <ActivityIndicator size="large" color="#1f6feb" />
            <Text style={styles.verifyingText}>Computing Face Vector (GhostFaceNet)...</Text>
            <Text style={styles.verifyingSub}>Running local similarity comparison</Text>
          </View>
        )}

        {/* Verification Result Cards */}
        {verificationResult.status !== 'IDLE' && (
          <View style={styles.resultCardContainer}>
            {verificationResult.status === 'SUCCESS' && (
              <View style={[styles.resultCard, styles.resultCardSuccess]}>
                <Svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#2ea44f" strokeWidth="2.5">
                  <Path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <Path d="M22 4L12 14.01l-3-3" />
                </Svg>
                <Text style={styles.resultTitle}>Identity Verified</Text>
                <Text style={styles.resultName}>{verificationResult.name}</Text>
                <Text style={styles.resultMeta}>ID: {verificationResult.id}</Text>
                <Text style={styles.resultMatchText}>Match Confidence: {((verificationResult.similarity || 0) * 100).toFixed(1)}%</Text>
                <TouchableOpacity style={styles.resultBtn} onPress={handleRetry}>
                  <Text style={styles.resultBtnText}>Scan Next</Text>
                </TouchableOpacity>
              </View>
            )}

            {verificationResult.status === 'FAILED_SPOOF' && (
              <View style={[styles.resultCard, styles.resultCardFailed]}>
                <Svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#da363c" strokeWidth="2.5">
                  <Path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01" />
                </Svg>
                <Text style={styles.resultTitle}>Spoof Attack Blocked</Text>
                <Text style={styles.resultSub}>Liveness texture verification failed (MiniFASNetV2).</Text>
                <Text style={styles.resultDetail}>Static photo print or digital screen detected.</Text>
                <TouchableOpacity style={[styles.resultBtn, { backgroundColor: '#da363c' }]} onPress={handleRetry}>
                  <Text style={styles.resultBtnText}>Try Again</Text>
                </TouchableOpacity>
              </View>
            )}

            {verificationResult.status === 'FAILED_MISMATCH' && (
              <View style={[styles.resultCard, styles.resultCardFailed]}>
                <Svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#f0883e" strokeWidth="2.5">
                  <Circle cx="12" cy="12" r="10" />
                  <Path d="M8 15s1.5-2 4-2 4 2 4 2M9 9h.01M15 9h.01" />
                </Svg>
                <Text style={styles.resultTitle}>Access Denied</Text>
                <Text style={styles.resultSub}>Face embedding does not match any enrolled personnel profile.</Text>
                <TouchableOpacity style={[styles.resultBtn, { backgroundColor: '#f0883e' }]} onPress={handleRetry}>
                  <Text style={styles.resultBtnText}>Try Again</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Simulator Control Panel */}
      {isDemoMode && scannerActive && (
        <View style={styles.simulatorControls}>
          <Text style={styles.simControlTitle}>SIMULATOR RESPONSE DRIVERS</Text>
          <View style={styles.controlRow}>
            <TouchableOpacity style={styles.controlBtn} onPress={() => handleSimulateChallengeProgress(true)}>
              <Text style={styles.controlBtnText}>Execute Liveness Step</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.controlBtn, { backgroundColor: '#4a151b' }]} onPress={() => handleSimulateChallengeProgress(false)}>
              <Text style={[styles.controlBtnText, { color: '#ff7b72' }]}>Inject Spoof Attack</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

// ==================== ENROLLMENT SCREEN ====================
interface EnrollProps {
  onClose: () => void;
}

function EnrollScreen({ onClose }: EnrollProps) {
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [role, setRole] = useState('');
  const [dept, setDept] = useState('');
  const [enrolling, setEnrolling] = useState(false);

  const handleEnroll = async () => {
    if (!name || !id || !role || !dept) {
      Alert.alert("Validation Error", "All fields are required.");
      return;
    }

    setEnrolling(true);
    try {
      // Simulate face capture & feature extraction (Create unique random face embedding vector)
      setTimeout(async () => {
        const faceEmbedding = [];
        const seed = Math.random() * 100;
        for (let i = 0; i < 512; i++) {
          faceEmbedding.push(Math.sin(seed + i) * 0.04);
        }

        const newPersonnel: Personnel = {
          id: id.trim(),
          name: name.trim(),
          role: role.trim(),
          department: dept.trim(),
          faceEmbedding,
          createdAt: Date.now()
        };

        await enrollPersonnel(newPersonnel);
        setEnrolling(false);
        Alert.alert("Enrollment Successful", `Successfully registered ${name} in secure database.`, [
          { text: "OK", onPress: onClose }
        ]);
      }, 1000);

    } catch (e) {
      setEnrolling(false);
      Alert.alert("Database Error", "Failed to enroll personnel in encrypted table.");
    }
  };

  return (
    <ScrollView style={styles.scrollContainer} contentContainerStyle={styles.scrollContent}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Register New Personnel</Text>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.seeAllText}>Cancel</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.inputLabel}>PERSONNEL ID (Unique)</Text>
        <TextInput 
          style={styles.input} 
          placeholder="e.g., NHAI_204" 
          placeholderTextColor="#484f58"
          value={id}
          onChangeText={setId}
        />

        <Text style={styles.inputLabel}>FULL NAME</Text>
        <TextInput 
          style={styles.input} 
          placeholder="e.g., Rajesh Sharma" 
          placeholderTextColor="#484f58"
          value={name}
          onChangeText={setName}
        />

        <Text style={styles.inputLabel}>ROLE / DESIGNATION</Text>
        <TextInput 
          style={styles.input} 
          placeholder="e.g., Site Supervisor" 
          placeholderTextColor="#484f58"
          value={role}
          onChangeText={setRole}
        />

        <Text style={styles.inputLabel}>DEPARTMENT</Text>
        <TextInput 
          style={styles.input} 
          placeholder="e.g., Highway Quality Audits" 
          placeholderTextColor="#484f58"
          value={dept}
          onChangeText={setDept}
        />

        <TouchableOpacity 
          style={styles.enrollSubmitButton} 
          onPress={handleEnroll}
          disabled={enrolling}
        >
          {enrolling ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Text style={styles.enrollSubmitText}>Simulate Camera Scan & Enroll</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

// ==================== LOGS VIEW SCREEN ====================
interface LogsProps {
  logs: AttendanceLog[];
  onClose: () => void;
}

function LogsScreen({ logs, onClose }: LogsProps) {
  return (
    <View style={styles.logsViewContainer}>
      <View style={styles.logsHeader}>
        <Text style={styles.logsTitle}>Attendance Audit Logs</Text>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.seeAllText}>Close</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.logsListContainer}>
        {logs.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No logs recorded.</Text>
          </View>
        ) : (
          logs.map((log) => (
            <View key={log.id} style={styles.auditLogItem}>
              <View style={styles.auditLogHeader}>
                <Text style={styles.auditLogId}>ID: {log.personnelId}</Text>
                <View style={[styles.syncStatusPill, log.syncState === 1 ? styles.pillSynced : styles.pillLocal]}>
                  <Text style={styles.pillText}>{log.syncState === 1 ? 'SYNCED' : 'LOCAL'}</Text>
                </View>
              </View>
              <View style={styles.auditLogMetaRow}>
                <Text style={styles.auditLogMeta}>Time: {new Date(log.authTimestamp).toLocaleString()}</Text>
                <Text style={styles.auditLogMeta}>Match: {(log.confidenceScore * 100).toFixed(1)}%</Text>
              </View>
              <View style={styles.auditLogLivenessRow}>
                <Text style={styles.auditLogMeta}>
                  Liveness: {log.livenessStatus === 2 ? 'Passed (2-Tier)' : 'Active-Only'}
                </Text>
              </View>
              <Text style={styles.auditLogSignature} numberOfLines={1}>
                HMAC-Keystore: {log.signedChecksum}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

// ==================== STYLESHEETS ====================
const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
    backgroundColor: '#090d13',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#090d13',
  },
  loadingText: {
    marginTop: 15,
    color: '#8b949e',
    fontSize: 14,
    fontFamily: 'System'
  },
  header: {
    height: 56,
    borderBottomWidth: 1,
    borderBottomColor: '#21262d',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#0d1117',
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2ea44f',
    marginRight: 10,
  },
  logoText: {
    color: '#f0f6fc',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  statusBadge: {
    backgroundColor: '#1f6feb22',
    borderColor: '#1f6feb44',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  statusBadgeText: {
    color: '#58a6ff',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  content: {
    flex: 1,
  },
  bottomNav: {
    height: 64,
    borderTopWidth: 1,
    borderTopColor: '#21262d',
    flexDirection: 'row',
    backgroundColor: '#0d1117',
    paddingBottom: 4,
  },
  navItem: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navItemActive: {
    borderTopWidth: 2,
    borderTopColor: '#1f6feb',
  },
  navText: {
    fontSize: 10,
    color: '#8b949e',
    marginTop: 4,
  },
  navTextActive: {
    color: '#1f6feb',
    fontWeight: '600',
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  welcomeCard: {
    backgroundColor: '#161b22',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 8,
    padding: 16,
    marginBottom: 20,
  },
  welcomeTitle: {
    color: '#f0f6fc',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
  },
  welcomeSub: {
    color: '#8b949e',
    fontSize: 13,
    lineHeight: 18,
  },
  statsRow: {
    flexDirection: 'row',
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#161b22',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 8,
    padding: 14,
    marginHorizontal: 4,
  },
  statCardUnsynced: {
    borderColor: '#f0883e44',
    backgroundColor: '#f0883e0a',
  },
  statLabel: {
    fontSize: 10,
    color: '#8b949e',
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  statLabelUnsynced: {
    color: '#f0883e',
  },
  statValue: {
    fontSize: 28,
    color: '#f0f6fc',
    fontWeight: '700',
    marginBottom: 4,
  },
  statValueUnsynced: {
    color: '#f0883e',
  },
  statSub: {
    fontSize: 11,
    color: '#8b949e',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    marginTop: 8,
  },
  sectionTitle: {
    color: '#f0f6fc',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  seeAllText: {
    color: '#58a6ff',
    fontSize: 13,
  },
  primaryActionButton: {
    backgroundColor: '#1f6feb',
    borderRadius: 8,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  actionIconContainer: {
    marginRight: 16,
  },
  actionTextContainer: {
    flex: 1,
  },
  actionTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  actionSub: {
    color: '#c9d1d9',
    fontSize: 12,
    marginTop: 2,
  },
  rowActions: {
    flexDirection: 'row',
    marginBottom: 24,
  },
  secondaryActionCard: {
    flex: 1,
    backgroundColor: '#161b22',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 8,
    padding: 14,
    justifyContent: 'center',
  },
  syncActionCardGlow: {
    borderColor: '#1f6feb66',
    backgroundColor: '#1f6feb11',
  },
  syncActionCardTitleGlow: {
    color: '#58a6ff',
  },
  cardActionTitle: {
    color: '#f0f6fc',
    fontSize: 14,
    fontWeight: '600',
  },
  cardActionSub: {
    color: '#8b949e',
    fontSize: 11,
    marginTop: 4,
  },
  emptyCard: {
    backgroundColor: '#161b22',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 8,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    color: '#8b949e',
    fontSize: 13,
  },
  logItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#161b22',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  logIcon: {
    marginRight: 12,
  },
  logInfo: {
    flex: 1,
  },
  logName: {
    color: '#f0f6fc',
    fontSize: 14,
    fontWeight: '600',
  },
  logMeta: {
    color: '#8b949e',
    fontSize: 11,
    marginTop: 2,
  },
  logStatus: {
    alignItems: 'flex-end',
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginBottom: 4,
  },
  syncDotOnline: {
    backgroundColor: '#2ea44f',
  },
  syncDotOffline: {
    backgroundColor: '#f0883e',
  },
  syncStateText: {
    fontSize: 9,
    fontWeight: '700',
  },
  syncOnlineText: {
    color: '#2ea44f',
  },
  syncOfflineText: {
    color: '#f0883e',
  },

  // ==================== SCANNER SCREEN STYLES ====================
  scannerContainer: {
    flex: 1,
    backgroundColor: '#090d13',
  },
  scannerHeader: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#0d1117',
    borderBottomWidth: 1,
    borderBottomColor: '#21262d',
  },
  backButton: {
    paddingVertical: 4,
  },
  backText: {
    color: '#8b949e',
    fontSize: 14,
  },
  modeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modeLabel: {
    color: '#8b949e',
    fontSize: 12,
    marginRight: 8,
  },
  toggleBtn: {
    width: 42,
    height: 22,
    borderRadius: 11,
    padding: 2,
  },
  toggleBtnActive: {
    backgroundColor: '#1f6feb',
  },
  toggleBtnInactive: {
    backgroundColor: '#30363d',
  },
  toggleCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ffffff',
  },
  toggleCircleActive: {
    alignSelf: 'flex-end',
  },
  toggleCircleInactive: {
    alignSelf: 'flex-start',
  },
  viewportContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  simulatorCamera: {
    width: '100%',
    height: '100%',
    backgroundColor: '#161b22',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  simFaceSvg: {
    opacity: 0.15,
    marginBottom: 20,
  },
  scanLine: {
    position: 'absolute',
    top: 50,
    width: '100%',
    height: 2,
    backgroundColor: '#1f6feb',
    opacity: 0.7,
  },
  simText: {
    color: '#58a6ff',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.0,
    opacity: 0.6,
  },
  nativeCameraOutline: {
    borderWidth: 1,
    borderColor: '#2ea44f44',
    borderRadius: 8,
    padding: 24,
    alignItems: 'center',
    backgroundColor: '#2ea44f08',
  },
  nativeCameraText: {
    color: '#2ea44f',
    marginTop: 12,
    fontSize: 12,
    fontWeight: '600',
  },
  targetFrame: {
    width: width * 0.7,
    height: width * 0.7,
    position: 'absolute',
    borderWidth: 1,
    borderColor: '#ffffff1a',
  },
  cornerTL: {
    position: 'absolute',
    top: -2,
    left: -2,
    width: 24,
    height: 24,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderColor: '#1f6feb',
  },
  cornerTR: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 24,
    height: 24,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderColor: '#1f6feb',
  },
  cornerBL: {
    position: 'absolute',
    bottom: -2,
    left: -2,
    width: 24,
    height: 24,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderColor: '#1f6feb',
  },
  cornerBR: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 24,
    height: 24,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderColor: '#1f6feb',
  },
  promptOverlay: {
    position: 'absolute',
    bottom: 40,
    width: width * 0.8,
    backgroundColor: '#0d1117ee',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  promptMainText: {
    color: '#f0f6fc',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
  },
  progressTrack: {
    width: '100%',
    height: 6,
    backgroundColor: '#21262d',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#2ea44f',
  },
  verifyingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#090d13f0',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  verifyingText: {
    color: '#f0f6fc',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 16,
  },
  verifyingSub: {
    color: '#8b949e',
    fontSize: 13,
    marginTop: 6,
  },
  resultCardContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#090d13d0',
    padding: 20,
  },
  resultCard: {
    width: '100%',
    backgroundColor: '#161b22',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
  },
  resultCardSuccess: {
    borderColor: '#2ea44f44',
  },
  resultCardFailed: {
    borderColor: '#da363c44',
  },
  resultTitle: {
    color: '#f0f6fc',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 8,
  },
  resultName: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  resultMeta: {
    color: '#8b949e',
    fontSize: 13,
    marginTop: 4,
  },
  resultMatchText: {
    color: '#2ea44f',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
  },
  resultSub: {
    color: '#ff7b72',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
  },
  resultDetail: {
    color: '#8b949e',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
  },
  resultBtn: {
    marginTop: 24,
    backgroundColor: '#2ea44f',
    width: '100%',
    paddingVertical: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
  resultBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  simulatorControls: {
    padding: 16,
    backgroundColor: '#0d1117',
    borderTopWidth: 1,
    borderTopColor: '#21262d',
  },
  simControlTitle: {
    color: '#8b949e',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 10,
    textAlign: 'center',
  },
  controlRow: {
    flexDirection: 'row',
  },
  controlBtn: {
    flex: 1,
    height: 40,
    backgroundColor: '#1f6feb',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
  },
  controlBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },

  // ==================== ENROLL SCREEN STYLES ====================
  formCard: {
    backgroundColor: '#161b22',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 8,
    padding: 16,
    marginTop: 8,
  },
  inputLabel: {
    color: '#8b949e',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    height: 44,
    backgroundColor: '#090d13',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 6,
    paddingHorizontal: 12,
    color: '#f0f6fc',
    fontSize: 14,
  },
  enrollSubmitButton: {
    backgroundColor: '#2ea44f',
    height: 48,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 8,
  },
  enrollSubmitText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },

  // ==================== LOGS VIEW SCREEN STYLES ====================
  logsViewContainer: {
    flex: 1,
    backgroundColor: '#090d13',
  },
  logsHeader: {
    height: 56,
    borderBottomWidth: 1,
    borderBottomColor: '#21262d',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#0d1117',
  },
  logsTitle: {
    color: '#f0f6fc',
    fontSize: 16,
    fontWeight: '700',
  },
  logsListContainer: {
    flex: 1,
    padding: 16,
  },
  auditLogItem: {
    backgroundColor: '#161b22',
    borderWidth: 1,
    borderColor: '#30363d',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  auditLogHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  auditLogId: {
    color: '#f0f6fc',
    fontSize: 14,
    fontWeight: '600',
  },
  syncStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  pillSynced: {
    backgroundColor: '#2ea44f22',
    borderWidth: 1,
    borderColor: '#2ea44f44',
  },
  pillLocal: {
    backgroundColor: '#f0883e22',
    borderWidth: 1,
    borderColor: '#f0883e44',
  },
  pillText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#ffffff',
  },
  auditLogMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  auditLogMeta: {
    color: '#8b949e',
    fontSize: 11,
  },
  auditLogLivenessRow: {
    marginBottom: 6,
  },
  auditLogSignature: {
    color: '#8b949e',
    fontSize: 9,
    fontFamily: 'monospace',
    backgroundColor: '#0d1117',
    padding: 6,
    borderRadius: 4,
    marginTop: 4,
  }
});
