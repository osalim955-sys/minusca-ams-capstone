'use strict';
// Optional local branding. Place logo.png in src/client/brand/ on the workshop server only.
// The folder is git-ignored: the repository is public, and the UN emblem may be used only
// with authorization, so the logo must never be committed.
const fs = require('fs');
const path = require('path');

function brandingRoute(clientDir) {
  const logoPath = path.join(clientDir, 'brand', 'logo.png');
  return (req, res) => res.json({ logo: fs.existsSync(logoPath), alt: 'Mission logo' });
}

module.exports = { brandingRoute };
