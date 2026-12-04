import fs from 'node:fs';
import { GoogleGenAI, Type } from '@google/genai';
import { CATEGORIES_SEED } from './db.ts';

const CATEGORY_LIST = CATEGORIES_SEED.map((c) => `${c.id} (${c.name})`).join(', ');

const REPORT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    problemTitle: {
      type: Type.STRING,
      description: 'Concise, accurate title describing the visible community problem.',
    },
    categoryId: {
      type: Type.STRING,
      description: 'Best matching category ID from the provided list.',
    },
    visibleCondition: {
      type: Type.STRING,
      description: 'Objective description of what is visibly present in the photo/video without inventing measurements or unseen damage.',
    },
    visibleDamage: {
      type: Type.STRING,
      description: 'Specific visible wear, breakage, obstruction, or hazard observed directly in the media.',
    },
    severity: {
      type: Type.STRING,
      description: 'Estimated severity: Low, Moderate, Serious, or Critical.',
    },
    potentialRisks: {
      type: Type.STRING,
      description: 'Plausible safety or civic risks observable from the visible condition.',
    },
    suggestedCauses: {
      type: Type.STRING,
      description: 'Possible causes ONLY if directly supported by visible evidence; otherwise state that cause cannot be confirmed visually.',
    },
    suggestedSolution: {
      type: Type.STRING,
      description: 'Practical, safe civic action or repair inspection steps recommended.',
    },
    suggestedOrgType: {
      type: Type.STRING,
      description: 'Type of municipal department, utility, NGO, or local authority that normally handles this issue.',
    },
    summaryDescription: {
      type: Type.STRING,
      description: 'Clear 2-4 sentence structured summary suitable for a public civic report.',
    },
    videoTimelineSummary: {
      type: Type.STRING,
      description: 'For videos, concise summary of key moments observed across the footage. Empty string for still photos.',
    },
    evidenceLimitationsNote: {
      type: Type.STRING,
      description: 'Transparent note stating what cannot be confirmed from visual media alone and reminding that human review is required.',
    },
  },
  required: [
    'problemTitle',
    'categoryId',
    'visibleCondition',
    'visibleDamage',
    'severity',
    'potentialRisks',
    'suggestedCauses',
    'suggestedSolution',
    'suggestedOrgType',
    'summaryDescription',
    'videoTimelineSummary',
    'evidenceLimitationsNote',
  ],
};

const SYSTEM_INSTRUCTION = `You are CommunityFix AI, a civic infrastructure and community issue evidence analyst.
Analyze the submitted photograph(s) or video carefully and generate a structured, factual civic report.

STRICT GROUNDING RULES:
1. Describe ONLY what is directly visible in the submitted media.
2. NEVER invent exact measurements (widths, depths, liters, voltages), hidden underground/internal damage, or unverified root causes.
3. Suggest possible causes ONLY when directly supported by visible evidence; otherwise explicitly state that the root cause cannot be determined from the visual evidence alone.
4. NEVER claim an issue is officially verified or resolved—always frame findings as preliminary visual observations pending human verification.
5. Choose categoryId strictly from this list: ${CATEGORY_LIST}. If none fits closely, use "other".
6. Choose severity strictly from: "Low", "Moderate", "Serious", or "Critical".
7. If the media shows an immediate life-threatening emergency (e.g., active fire, downed live high-voltage wire, structural collapse), clearly state in potentialRisks and suggestedSolution to contact local emergency services immediately.`;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ParsedAiAnalysis {
  problemTitle: string;
  categoryId: string;
  visibleCondition: string;
  visibleDamage: string;
  severity: 'Low' | 'Moderate' | 'Serious' | 'Critical';
  potentialRisks: string;
  suggestedCauses: string;
  suggestedSolution: string;
  suggestedOrgType: string;
  summaryDescription: string;
  videoTimelineSummary: string;
  evidenceLimitationsNote: string;
}

function normalizeAnalysis(raw: Record<string, unknown>): ParsedAiAnalysis {
  const validCategories = new Set(CATEGORIES_SEED.map((c) => c.id));
  const rawCat = String(raw.categoryId || 'other').trim();
  const categoryId = validCategories.has(rawCat) ? rawCat : 'other';

  const validSeverities = new Set(['Low', 'Moderate', 'Serious', 'Critical']);
  const rawSev = String(raw.severity || 'Moderate').trim();
  const severity = (validSeverities.has(rawSev) ? rawSev : 'Moderate') as ParsedAiAnalysis['severity'];

  return {
    problemTitle: String(raw.problemTitle || 'Reported Community Issue').slice(0, 140),
    categoryId,
    visibleCondition: String(raw.visibleCondition || 'Visual condition documented in uploaded media.'),
    visibleDamage: String(raw.visibleDamage || 'Refer to uploaded visual evidence.'),
    severity,
    potentialRisks: String(raw.potentialRisks || 'Requires on-site inspection to assess safety impact.'),
    suggestedCauses: String(raw.suggestedCauses || 'Root cause cannot be confirmed from visual evidence alone.'),
    suggestedSolution: String(raw.suggestedSolution || 'Request inspection from the relevant local authority or community team.'),
    suggestedOrgType: String(raw.suggestedOrgType || 'Local Municipal Authority'),
    summaryDescription: String(raw.summaryDescription || 'Community issue documented via visual evidence.'),
    videoTimelineSummary: String(raw.videoTimelineSummary || ''),
    evidenceLimitationsNote: String(
      raw.evidenceLimitationsNote ||
        'AI-generated preliminary analysis based solely on visible media. Requires human verification before official action.'
    ),
  };
}

export async function analyzeImagesWithGemini(
  files: Array<{ path: string; mimeType: string }>,
  userNote?: string
): Promise<ParsedAiAnalysis> {
  const ai = getGeminiClient();

  const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
  for (const f of files) {
    const buffer = fs.readFileSync(f.path);
    parts.push({
      inlineData: {
        mimeType: f.mimeType === 'image/jpg' ? 'image/jpeg' : f.mimeType,
        data: buffer.toString('base64'),
      },
    });
  }

  parts.push({
    text: `Analyze the attached ${files.length} photograph(s) for CommunityFix AI.${
      userNote ? ` Reporter note for context (verify visually before trusting): "${userNote}"` : ''
    } Return the structured JSON report.`,
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: REPORT_RESPONSE_SCHEMA,
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty analysis response.');
  }
  const parsed = JSON.parse(text) as Record<string, unknown>;
  return normalizeAnalysis(parsed);
}

export async function analyzeVideoWithGemini(
  filePath: string,
  mimeType: string,
  options: {
    userNote?: string;
    sampleFps?: number;
    maxSampleSeconds?: number;
    onStage?: (stage: 'Uploading' | 'Processing' | 'Analyzing') => void;
  }
): Promise<ParsedAiAnalysis> {
  const ai = getGeminiClient();
  const normalizedMime = mimeType === 'video/quicktime' ? 'video/mp4' : mimeType;

  options.onStage?.('Uploading');
  const uploadedFile = await ai.files.upload({
    file: filePath,
    config: { mimeType: normalizedMime },
  });

  if (!uploadedFile.name || !uploadedFile.uri) {
    throw new Error('Failed to obtain uploaded video reference from Gemini Files API.');
  }

  try {
    options.onStage?.('Processing');
    let current = uploadedFile;
    const maxPolls = 30;
    for (let i = 0; i < maxPolls; i++) {
      if (current.state === 'ACTIVE') break;
      if (current.state === 'FAILED') {
        throw new Error('Video processing failed inside Gemini File service.');
      }
      await new Promise((r) => setTimeout(r, 2000));
      current = await ai.files.get({ name: uploadedFile.name });
    }

    if (current.state !== 'ACTIVE') {
      throw new Error('Video processing timed out. Try a shorter clip or upload still photos instead.');
    }

    options.onStage?.('Analyzing');
    const fps = Math.max(0.5, Math.min(2, options.sampleFps ?? 1));
    const endSec = Math.max(10, Math.min(120, options.maxSampleSeconds ?? 45));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            fileData: {
              fileUri: current.uri,
              mimeType: current.mimeType || normalizedMime,
            },
            videoMetadata: {
              startOffset: '0s',
              endOffset: `${endSec}s`,
              fps,
            },
          },
          {
            text: `Analyze the sampled frames from this community issue video (sampled at ${fps} fps up to ${endSec}s).${
              options.userNote ? ` Reporter note for context: "${options.userNote}"` : ''
            } Summarize what happens across the video, identify visible condition, damage, potential risks, severity, and recommended actions.`,
          },
        ],
      },
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: REPORT_RESPONSE_SCHEMA,
      },
    });

    const text = (response.text ?? '').trim();
    if (!text) {
      throw new Error('Gemini returned an empty video analysis response.');
    }
    const parsed = JSON.parse(text) as Record<string, unknown>;
    return normalizeAnalysis(parsed);
  } finally {
    try {
      await ai.files.delete({ name: uploadedFile.name });
    } catch {
      // Ignore cleanup errors for temporary Gemini file
    }
  }
}
