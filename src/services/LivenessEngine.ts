import { evaluateLiveness } from './FaceAuthService';

export type LivenessChallenge = 'BLINK' | 'SMILE' | 'TURN_LEFT' | 'TURN_RIGHT' | 'NONE';

export interface LivenessState {
  currentChallenge: LivenessChallenge;
  progress: number; // 0 to 1
  completed: boolean;
  failed: boolean;
  message: string;
}

class LivenessEngine {
  private activeChallenges: LivenessChallenge[] = [];
  private currentChallengeIndex = 0;
  private challengeTimeout = 6000; // 6 seconds per challenge
  private challengeStartTime = 0;
  
  // Blink tracking state
  private eyesClosed = false;
  private blinkCount = 0;
  private lastBlinkTime = 0;
  
  // Smile tracking state
  private smileBaseReset = true;
  
  // Final result flags
  private isActiveLivenessPassed = false;
  private isLivenessCompleted = false;

  constructor() {
    this.reset();
  }

  // Resets the liveness engine and generates a random sequence of 2 challenges
  public reset() {
    const pool: LivenessChallenge[] = ['BLINK', 'SMILE', 'TURN_LEFT', 'TURN_RIGHT'];
    
    // Select 2 random distinct challenges
    const shuffled = [...pool].sort(() => 0.5 - Math.random());
    this.activeChallenges = shuffled.slice(0, 2);
    
    this.currentChallengeIndex = 0;
    this.challengeStartTime = Date.now();
    this.isActiveLivenessPassed = false;
    this.isLivenessCompleted = false;
    
    // Reset specific challenge tracking
    this.eyesClosed = false;
    this.blinkCount = 0;
    this.lastBlinkTime = 0;
    this.smileBaseReset = true;
  }

  public getCurrentChallenge(): LivenessChallenge {
    if (this.currentChallengeIndex >= this.activeChallenges.length) {
      return 'NONE';
    }
    return this.activeChallenges[this.currentChallengeIndex];
  }

  public getChallengeMessage(challenge: LivenessChallenge): string {
    switch (challenge) {
      case 'BLINK':
        return "Blink your eyes twice";
      case 'SMILE':
        return "Give a big smile";
      case 'TURN_LEFT':
        return "Slowly turn your head to the left";
      case 'TURN_RIGHT':
        return "Slowly turn your head to the right";
      default:
        return "Scanning face...";
    }
  }

  // Evaluates a single frame's face telemetry for active liveness
  // mlKitFace is the output object from react-native-vision-camera-face-detector
  public update(mlKitFace: any): LivenessState {
    const now = Date.now();
    const current = this.getCurrentChallenge();

    // Check for overall timeout
    if (current !== 'NONE' && now - this.challengeStartTime > this.challengeTimeout) {
      return {
        currentChallenge: current,
        progress: 0,
        completed: false,
        failed: true,
        message: "Time out! Please try again."
      };
    }

    if (current === 'NONE') {
      return {
        currentChallenge: 'NONE',
        progress: 1.0,
        completed: true,
        failed: false,
        message: "Liveness verification successful!"
      };
    }

    let challengePassed = false;
    let progress = 0;

    switch (current) {
      case 'BLINK': {
        const leftEyeOpen = mlKitFace.leftEyeOpenProbability ?? 1.0;
        const rightEyeOpen = mlKitFace.rightEyeOpenProbability ?? 1.0;
        
        // Blink starts when eyes are closed (probability < 0.15)
        if (leftEyeOpen < 0.15 && rightEyeOpen < 0.15) {
          if (!this.eyesClosed) {
            this.eyesClosed = true;
            this.lastBlinkTime = now;
          }
        } 
        // Blink completes when eyes reopen (probability > 0.75) within 800ms
        else if (leftEyeOpen > 0.75 && rightEyeOpen > 0.75 && this.eyesClosed) {
          this.eyesClosed = false;
          if (now - this.lastBlinkTime < 800) {
            this.blinkCount++;
            console.log(`Blink detected! Total: ${this.blinkCount}`);
          }
        }

        progress = Math.min(1.0, this.blinkCount / 2);
        if (this.blinkCount >= 2) {
          challengePassed = true;
        }
        break;
      }

      case 'SMILE': {
        const smileProb = mlKitFace.smilingProbability ?? 0.0;
        
        if (this.smileBaseReset && smileProb < 0.3) {
          this.smileBaseReset = false;
        }

        // Validate smile when probability exceeds 0.75
        progress = Math.min(1.0, smileProb / 0.75);
        if (smileProb > 0.75) {
          challengePassed = true;
        }
        break;
      }

      case 'TURN_LEFT': {
        // Yaw angle: Left turns correspond to positive yaw values (typically > 20 degrees)
        const yaw = mlKitFace.yawAngle ?? 0.0;
        progress = Math.min(1.0, Math.max(0, yaw) / 22);
        if (yaw > 22) {
          challengePassed = true;
        }
        break;
      }

      case 'TURN_RIGHT': {
        // Yaw angle: Right turns correspond to negative yaw values (typically < -20 degrees)
        const yaw = mlKitFace.yawAngle ?? 0.0;
        progress = Math.min(1.0, Math.max(0, -yaw) / 22);
        if (yaw < -22) {
          challengePassed = true;
        }
        break;
      }
    }

    if (challengePassed) {
      console.log(`Challenge ${current} passed!`);
      this.currentChallengeIndex++;
      this.challengeStartTime = now;
      
      // Reset tracking vars for next challenge
      this.eyesClosed = false;
      this.blinkCount = 0;
      this.smileBaseReset = true;

      // Check if we finished all challenges
      if (this.currentChallengeIndex >= this.activeChallenges.length) {
        this.isActiveLivenessPassed = true;
        return {
          currentChallenge: 'NONE',
          progress: 1.0,
          completed: true,
          failed: false,
          message: "Active liveness passed. Analysing texture..."
        };
      }
    }

    return {
      currentChallenge: this.getCurrentChallenge(),
      progress: progress,
      completed: false,
      failed: false,
      message: this.getChallengeMessage(this.getCurrentChallenge())
    };
  }

  // Runs active + passive combined verification
  // Returns final decision (true = human, false = spoof)
  // passiveFaceBuffer is raw uint8 RGB pixels (80x80) from the trigger frame
  public performPassiveLivenessCheck(passiveFaceBuffer: Uint8Array): boolean {
    if (!this.isActiveLivenessPassed) {
      console.warn("Cannot run passive liveness before active liveness passes.");
      return false;
    }

    // Run passive TFLite MiniFASNet texture check
    const spoofProbability = evaluateLiveness(passiveFaceBuffer);
    console.log(`Passive liveness spoof probability: ${spoofProbability.toFixed(4)}`);

    // If spoof probability is less than 50%, it's real skin texture
    const isRealPerson = spoofProbability < 0.50;
    this.isLivenessCompleted = true;
    
    return isRealPerson;
  }
}

export const livenessEngine = new LivenessEngine();
