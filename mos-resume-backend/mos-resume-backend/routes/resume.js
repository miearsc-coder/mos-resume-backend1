/**
 * routes/resume.js
 *
 * POST /api/resume/generate
 *   - Requires valid Bearer token (issued after payment)
 *   - Validates input fields
 *   - Calls Anthropic and returns structured resume JSON
 */

const express = require('express');
const router  = express.Router();
const { requireAccess, consumeSingleToken } = require('../middleware/auth');
const { generateLimiter } = require('../middleware/rateLimit');
const { generateResume } = require('../lib/generateResume');

// Input validation helper
function validateInput(body) {
  const errors = [];
  if (!body.duties || body.duties.trim().length < 20) {
    errors.push('duties: must be at least 20 characters describing your experience');
  }
  if (!body.mos && !body.mosTitle) {
    errors.push('mos or mosTitle: at least one is required');
  }
  if (body.duties && body.duties.length > 2000) {
    errors.push('duties: max 2000 characters');
  }
  return errors;
}

// POST /api/resume/generate
router.post('/generate', generateLimiter, requireAccess, async (req, res, next) => {
  try {
    // Validate
    const errors = validateInput(req.body);
    if (errors.length) {
      return res.status(400).json({ error: 'Validation failed', details: errors });
    }

    // Sanitise — only pass known fields to the AI
    const veteranData = {
      branch:     req.body.branch     || '',
      mos:        req.body.mos        || '',
      mosTitle:   req.body.mosTitle   || '',
      rank:       req.body.rank       || '',
      years:      req.body.years      || '',
      duties:     req.body.duties.trim(),
      deployments: req.body.deployments || '',
      awards:     req.body.awards     || '',
      industry:   req.body.industry   || '',
      targetJob:  req.body.targetJob  || '',
      education:  req.body.education  || '',
      certs:      req.body.certs      || '',
    };

    const resume = await generateResume(veteranData);

    // Mark single-use token as consumed
    if (req.tokenPayload?.type === 'single') {
      consumeSingleToken(req.tokenPayload.jti);
    }

    res.json({ success: true, resume });

  } catch (err) {
    next(err);
  }
});

module.exports = router;
