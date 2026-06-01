import { loadTensorflowModel, TensorflowModel } from 'react-native-fast-tflite';
import { getEnrolledPersonnelList, Personnel } from '../database/database';

let recognitionModel: TensorflowModel | null = null;
let livenessModel: TensorflowModel | null = null;

// Initialize and load both models
export async function initializeFaceAuth(): Promise<void> {
  if (recognitionModel && livenessModel) return;

  try {
    console.log("Loading MobileFaceNet face recognition model...");
    // Metro bundles these via the updated metro.config.js asset configurations
    recognitionModel = await loadTensorflowModel(require('../../assets/MobileFaceNet.tflite'));
    console.log("MobileFaceNet loaded. Input shape:", recognitionModel.inputs[0].shape);

    console.log("Loading FaceAntiSpoofing liveness model...");
    livenessModel = await loadTensorflowModel(require('../../assets/FaceAntiSpoofing.tflite'));
    console.log("FaceAntiSpoofing loaded. Input shape:", livenessModel.inputs[0].shape);
  } catch (error) {
    console.error("Failed to load edge-AI TFLite models:", error);
    throw error;
  }
}

export function getRecognitionModel(): TensorflowModel | null {
  return recognitionModel;
}

export function getLivenessModel(): TensorflowModel | null {
  return livenessModel;
}

// Compute Cosine Similarity between two embedding vectors
export function calculateCosineSimilarity(vecA: number[], vecB: number[]): number {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Applies real-time light normalization preprocessing
// Implements a fast Gamma Correction lookup table (LUT) directly on raw pixel buffer
export function preprocessFaceBuffer(
  rawBuffer: Uint8Array, 
  width: number, 
  height: number
): Uint8Array {
  // 1. Calculate average brightness of the face crop
  let totalBrightness = 0;
  const totalPixels = width * height;
  for (let i = 0; i < rawBuffer.length; i += 3) {
    // Standard RGB to Luminance formula
    const r = rawBuffer[i];
    const g = rawBuffer[i + 1];
    const b = rawBuffer[i + 2];
    totalBrightness += (0.299 * r + 0.587 * g + 0.114 * b);
  }
  const avgBrightness = totalBrightness / totalPixels;

  // 2. Determine dynamic Gamma correction factor based on environmental lighting
  let gamma = 1.0;
  if (avgBrightness < 60) {
    gamma = 0.6; // Low light: expand dark region Dynamic Range
  } else if (avgBrightness > 190) {
    gamma = 1.4; // Harsh sunlight: compress bright highlights and reduce glare
  }

  if (gamma === 1.0) {
    return rawBuffer; // No correction needed
  }

  // 3. Create Gamma Lookup Table (LUT) for O(1) pixel transformation speed
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    lut[i] = Math.min(255, Math.floor(255 * Math.pow(i / 255.0, gamma)));
  }

  // 4. Transform pixel values
  const correctedBuffer = new Uint8Array(rawBuffer.length);
  for (let i = 0; i < rawBuffer.length; i++) {
    correctedBuffer[i] = lut[rawBuffer[i]];
  }

  return correctedBuffer;
}

// Extracts 512-dim embedding vector from cropped face pixels
export function extractEmbedding(facePixels: Uint8Array): number[] {
  if (!recognitionModel) {
    throw new Error("Recognition model is not initialized.");
  }

  // Preprocess input (112x112 RGB) to normalize brightness/shadows
  const enhancedPixels = preprocessFaceBuffer(facePixels, 112, 112);

  // MobileFaceNet expects float32 normalized input [0, 1] or [-1, 1]
  // Let's convert our uint8 buffer to Float32Array
  const floatBuffer = new Float32Array(112 * 112 * 3);
  for (let i = 0; i < enhancedPixels.length; i++) {
    // Normalizing [0, 255] to [-1, 1] which is typical for MobileFaceNet
    floatBuffer[i] = (enhancedPixels[i] - 127.5) / 128.0;
  }

  // Run model inference (synchronously on C++ thread)
  const outputBuffers = recognitionModel.runSync([floatBuffer] as any);
  const rawOutput = new Float32Array(outputBuffers[0] as any);

  // Extract 512-dim embedding array
  return Array.from(rawOutput);
}

// Evaluates whether a face is real or spoof (MiniFASNetV2)
// Returns spoof probability (0.0 = real, 1.0 = spoof)
export function evaluateLiveness(facePixels: Uint8Array): number {
  if (!livenessModel) {
    throw new Error("Liveness model is not initialized.");
  }

  // MiniFASNetV2 expects 80x80 RGB input
  const floatBuffer = new Float32Array(80 * 80 * 3);
  for (let i = 0; i < facePixels.length; i++) {
    // Normalize to [0, 1]
    floatBuffer[i] = facePixels[i] / 255.0;
  }

  const outputBuffers = livenessModel.runSync([floatBuffer] as any);
  const rawOutput = new Float32Array(outputBuffers[0] as any);

  // The model typically outputs 2 classes: [real_score, spoof_score] or softmax probabilities
  // Let's compute softmax if it's raw logits
  const exp0 = Math.exp(rawOutput[0]);
  const exp1 = Math.exp(rawOutput[1]);
  const sum = exp0 + exp1;
  const spoofProbability = sum > 0 ? exp1 / sum : 0.5;

  return spoofProbability;
}

export interface MatchResult {
  matchFound: boolean;
  personnel?: Personnel;
  similarity: number;
}

// Matches a calculated embedding against the local database of enrolled users
export async function matchFaceToDatabase(embedding: number[], threshold: number = 0.72): Promise<MatchResult> {
  const personnelList = await getEnrolledPersonnelList();
  
  let bestMatch: Personnel | undefined = undefined;
  let maxSimilarity = -1;

  for (const personnel of personnelList) {
    const similarity = calculateCosineSimilarity(embedding, personnel.faceEmbedding);
    if (similarity > maxSimilarity) {
      maxSimilarity = similarity;
      bestMatch = personnel;
    }
  }

  const matchFound = maxSimilarity >= threshold;

  return {
    matchFound,
    personnel: matchFound ? bestMatch : undefined,
    similarity: maxSimilarity
  };
}
