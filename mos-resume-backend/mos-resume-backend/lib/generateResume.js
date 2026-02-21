/**
 * lib/generateResume.js
 *
 * Calls the Anthropic API and returns structured resume data.
 * The API key lives here on the server — never exposed to the client.
 */

const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `You are an expert military-to-civilian resume writer. You translate military jargon, MOS codes, and service experience into compelling civilian language. Quantify achievements, use civilian industry terminology, and present veterans as highly competitive candidates. 

CRITICAL: Respond with valid JSON only. No markdown fences, no preamble, no explanation. Start your response with { and end with }.`;

function buildPrompt(d) {
  return `Generate a military-to-civilian resume package for this veteran.

VETERAN PROFILE:
- Branch: ${d.branch || 'Not specified'}
- MOS/Rate/AFSC: ${d.mos || 'N/A'} — ${d.mosTitle || 'N/A'}
- Rank at Separation: ${d.rank || 'Not specified'}
- Years of Service: ${d.years || 'Not specified'}
- Duties & Achievements: ${d.duties}
- Deployments: ${d.deployments || 'None listed'}
- Awards: ${d.awards || 'None listed'}
- Target Industry: ${d.industry || 'General civilian'}
- Target Job Title: ${d.targetJob || 'Not specified'}
- Education: ${d.education || 'Not listed'}
- Certifications/Clearances: ${d.certs || 'Not listed'}

Respond ONLY with this JSON structure (be concise — no field needs more than 2-3 sentences):
{
  "civilianJobTitle": "Best-fit civilian job title",
  "summary": "3-sentence professional summary, zero military jargon",
  "skills": {
    "leadership": ["skill1", "skill2", "skill3"],
    "technical": ["skill1", "skill2", "skill3"],
    "operational": ["skill1", "skill2", "skill3"]
  },
  "experience": [
    {
      "title": "Civilian-equivalent job title",
      "org": "Branch + unit type",
      "dates": "Approx dates based on ${d.years || 'N/A'} years service",
      "bullets": [
        "Metric-driven achievement bullet",
        "Impact-focused bullet",
        "Scope/leadership bullet"
      ]
    }
  ],
  "tips": [
    {"title": "Short tip title", "body": "1-2 sentence actionable advice for this veteran's transition"},
    {"title": "Short tip title", "body": "1-2 sentence actionable advice"},
    {"title": "Short tip title", "body": "1-2 sentence actionable advice"}
  ],
  "coverLetter": "Three paragraphs. Professional, confident, zero military jargon. Targeted to ${d.targetJob || d.industry || 'civilian workforce'}."
}`;
}

/**
 * @param {object} veteranData — form fields from the client
 * @returns {object} parsed resume JSON from Claude
 */
async function generateResume(veteranData) {
  const message = await client.messages.create({
    model: 'claude-opus-4-5',
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildPrompt(veteranData) }],
  });

  if (message.stop_reason === 'max_tokens') {
    throw new Error('Response was too long. Try shortening your duties description.');
  }

  const raw = message.content.map(b => b.text || '').join('').trim();

  // Strip any accidental markdown fences
  const clean = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/, '').trim();

  let parsed;
  try {
    parsed = JSON.parse(clean);
  } catch (e) {
    console.error('Failed to parse Anthropic response:', clean);
    throw new Error('AI returned malformed JSON. Please try again.');
  }

  return parsed;
}

module.exports = { generateResume };
