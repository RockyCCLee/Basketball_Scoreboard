// History Browser & Team/Player Track Record Analytics Engine
// Supports:
// - View 1: Browse saved Easy Stats HTML reports from Google Drive (14BGvyAmc0jLTixB6bKnXpsGHAGuAfuS1) & local storage/workspace
// - View 2: Team & Player Track Records + Game-by-Game Trend Charts

(function() {
  const LOCAL_HISTORY_KEY = 'dunkers_local_history_v1';

  // Save a snapshot into local history whenever user saves a match (Google Drive or Local)
  window.saveToLocalHistoryCache = function(state, htmlContent) {
    try {
      const existing = window.getLocalHistoryCache();
      const ts = window.getTimestampYYYYMMDDHHMMSS();
      const folderName = window.buildSubfolderName(state, ts);
      const htmlFileName = window.getExportHtmlFilename(state);
      const parsed = window.parseEasyStatsHTMLToSummary(htmlContent, {
        id: 'local_' + ts,
        folderName,
        htmlFileName,
        source: 'LOCAL_SAVED',
        updatedAt: new Date().toISOString()
      });
      parsed.htmlContent = htmlContent;
      existing.unshift(parsed);
      // Keep up to 30 most recent local snapshots
      localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(existing.slice(0, 30)));
    } catch (e) {
      console.warn('Could not save to local history cache:', e);
    }
  };

  window.getLocalHistoryCache = function() {
    try {
      const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) {}
    return [];
  };

  // Detect team bucket from folder name / team name / filename
  window.classifyHistoryTeamKey = function(folderName, teamName) {
    const combined = `${folderName || ''} ${teamName || ''}`.toUpperCase();
    if (combined.includes('B11_DD2') || combined.includes('B11 DUNKER') || combined.includes('B11 DONVALE')) {
      return 'B11_DD2';
    }
    if (combined.includes('B15_DD5') || combined.includes('B15 DUNKER') || combined.includes('U15 DUNKERS DD5') || combined.includes('DD5')) {
      return 'B15_DD5';
    }
    return 'CUSTOM';
  };

  function parseMadeAtt(str) {
    const m = String(str || '').trim().match(/^(\d+)\s*-\s*(\d+)$/);
    if (!m) return { made: 0, att: 0 };
    return { made: parseInt(m[1], 10) || 0, att: parseInt(m[2], 10) || 0 };
  }

  function parseMinutesVal(str) {
    const s = String(str || '').trim();
    if (!s || s === '-') return 0;
    if (s.includes(':')) {
      const parts = s.split(':');
      return (parseInt(parts[0], 10) || 0) + (parseInt(parts[1], 10) || 0) / 60;
    }
    return parseFloat(s) || 0;
  }

  /**
   * Parses any Easy Stats HTML file (both 21-column NBA style and 14-column classic style)
   * into a clean structured summary for View 1 & View 2.
   */
  window.parseEasyStatsHTMLToSummary = function(htmlString, meta = {}) {
    const doc = new DOMParser().parseFromString(htmlString || '', 'text/html');

    const dateEl = doc.querySelector('#game-date');
    const leftNameEl = doc.querySelector('#team-names-container .left');
    const rightNameEl = doc.querySelector('#team-names-container .right');
    const leftScoreEl = doc.querySelector('#team-score-left .title');
    const rightScoreEl = doc.querySelector('#team-score-right .title');

    const gameDate = (dateEl && dateEl.textContent.trim()) || meta.gameDate || '';
    const teamName = (leftNameEl && leftNameEl.textContent.trim()) || meta.teamName || 'Dunkers';
    const opponentName = (rightNameEl && rightNameEl.textContent.trim()) || meta.opponentName || 'Opponent';
    const ourScore = parseInt((leftScoreEl && leftScoreEl.textContent.trim()) || '0', 10) || 0;
    const oppScore = parseInt((rightScoreEl && rightScoreEl.textContent.trim()) || '0', 10) || 0;

    const players = [];
    let teamTotals = {
      fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0,
      oreb: 0, dreb: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, pf: 0, pts: ourScore
    };

    const statsTable = doc.querySelector('table#stats');
    if (statsTable) {
      const rows = Array.from(statsTable.querySelectorAll('tr'));
      if (rows.length > 1) {
        const headers = Array.from(rows[0].querySelectorAll('th, td')).map(c => c.textContent.trim().toUpperCase());
        const is21Col = headers.includes('FGM') && headers.includes('FGA');

        for (let i = 1; i < rows.length; i++) {
          const cells = Array.from(rows[i].querySelectorAll('td')).map(c => c.textContent.trim());
          if (cells.length < 5) continue;

          const label = cells[0];
          const upperLabel = label.toUpperCase();
          const isTotalRow = upperLabel === 'TOTALS' || upperLabel === teamName.toUpperCase();
          const isOppRow = upperLabel === opponentName.toUpperCase();

          if (isOppRow) continue;

          if (is21Col) {
            // 21-col: PLAYER | MIN | FGM | FGA | FG% | 3PM | 3PA | 3P% | FTM | FTA | FT% | OREB | DREB | REB | AST | STL | BLK | TO | PF | PTS | +/-
            const rowObj = {
              name: label,
              min: parseMinutesVal(cells[1]),
              fgm: parseInt(cells[2], 10) || 0,
              fga: parseInt(cells[3], 10) || 0,
              fg3m: parseInt(cells[5], 10) || 0,
              fg3a: parseInt(cells[6], 10) || 0,
              ftm: parseInt(cells[8], 10) || 0,
              fta: parseInt(cells[9], 10) || 0,
              oreb: parseInt(cells[11], 10) || 0,
              dreb: parseInt(cells[12], 10) || 0,
              reb: parseInt(cells[13], 10) || 0,
              ast: parseInt(cells[14], 10) || 0,
              stl: parseInt(cells[15], 10) || 0,
              blk: parseInt(cells[16], 10) || 0,
              to: parseInt(cells[17], 10) || 0,
              pf: parseInt(cells[18], 10) || 0,
              pts: parseInt(cells[19], 10) || 0,
              plusMinus: parseInt(cells[20], 10) || 0,
              played: parseMinutesVal(cells[1]) > 0 || (parseInt(cells[3], 10) || 0) > 0 || (parseInt(cells[19], 10) || 0) > 0
            };
            if (isTotalRow) {
              teamTotals = { ...rowObj };
            } else {
              players.push(rowObj);
            }
          } else {
            // 14-col: Name | fg | 3pt | ft | oreb | dreb | foul | stl | to | blk | asst | +/- | min | pts
            const fg = parseMadeAtt(cells[1]);
            const fg3 = parseMadeAtt(cells[2]);
            const ft = parseMadeAtt(cells[3]);
            const oreb = parseInt(cells[4], 10) || 0;
            const dreb = parseInt(cells[5], 10) || 0;
            const isDnp = cells[1] === '-' && (parseInt(cells[12], 10) || 0) === 0;
            const rowObj = {
              name: label,
              min: parseMinutesVal(cells[12]),
              fgm: fg.made,
              fga: fg.att,
              fg3m: fg3.made,
              fg3a: fg3.att,
              ftm: ft.made,
              fta: ft.att,
              oreb,
              dreb,
              reb: oreb + dreb,
              pf: parseInt(cells[6], 10) || 0,
              stl: parseInt(cells[7], 10) || 0,
              to: parseInt(cells[8], 10) || 0,
              blk: parseInt(cells[9], 10) || 0,
              ast: parseInt(cells[10], 10) || 0,
              plusMinus: parseInt(cells[11], 10) || 0,
              pts: parseInt(cells[13], 10) || 0,
              played: !isDnp
            };
            if (isTotalRow) {
              teamTotals = { ...rowObj };
            } else {
              players.push(rowObj);
            }
          }
        }
      }
    }

    const teamKey = window.classifyHistoryTeamKey(meta.folderName || meta.htmlFileName, teamName);
    const parsedTimestamp = Date.parse(gameDate) || Date.parse(meta.updatedAt) || 0;

    return {
      id: meta.id || ('hist_' + Math.random().toString(36).slice(2, 8)),
      folderName: meta.folderName || `${teamName} vs ${opponentName}`,
      htmlFileId: meta.htmlFileId || null,
      htmlFileName: meta.htmlFileName || `${teamName} vs ${opponentName}.html`,
      source: meta.source || 'GOOGLE_DRIVE',
      updatedAt: meta.updatedAt || '',
      sortTime: parsedTimestamp,
      teamKey,
      teamName,
      opponentName,
      gameDate,
      ourScore,
      oppScore,
      result: ourScore > oppScore ? 'W' : (ourScore < oppScore ? 'L' : 'D'),
      teamTotals,
      players,
      htmlContent: htmlString
    };
  };

  /**
   * Discovers local workspace box-score HTML files when running on localhost (for local testing)
   */
  window.discoverLocalWorkspaceHtmlFiles = async function() {
    const results = [];
    try {
      const resp = await fetch('./', { cache: 'no-store' });
      if (!resp.ok) return results;
      const listingHtml = await resp.text();
      const doc = new DOMParser().parseFromString(listingHtml, 'text/html');
      const links = Array.from(doc.querySelectorAll('a'))
        .map(a => decodeURIComponent(a.getAttribute('href') || ''))
        .filter(href => href.toLowerCase().includes('box-scores') && href.toLowerCase().endsWith('.html'));

      for (const fileName of links) {
        try {
          const fResp = await fetch('./' + encodeURIComponent(fileName), { cache: 'no-store' });
          if (fResp.ok) {
            const htmlStr = await fResp.text();
            const parsed = window.parseEasyStatsHTMLToSummary(htmlStr, {
              id: 'workspace_' + fileName,
              folderName: fileName.replace(/\.html$/i, ''),
              htmlFileName: fileName,
              source: 'LOCAL_WORKSPACE'
            });
            results.push(parsed);
          }
        } catch (e) {}
      }
    } catch (e) {}
    return results;
  };

  /**
   * Loads all history items from Google Drive (if connected) + Local Cache + Local Workspace HTMLs
   */
  window.loadAllHistoryRecords = async function() {
    const records = [];
    let driveStatus = 'NOT_CONFIGURED';
    let driveError = null;

    // 1. Try Google Drive Folder 14BGvyAmc0jLTixB6bKnXpsGHAGuAfuS1
    try {
      const driveList = await window.listHistoryFromGoogleDrive();
      driveStatus = 'CONNECTED';
      for (const item of driveList) {
        if (item.htmlFileId) {
          try {
            const htmlContent = await window.fetchHistoryFileFromGoogleDrive(item.htmlFileId);
            const parsed = window.parseEasyStatsHTMLToSummary(htmlContent, {
              id: item.id,
              folderName: item.folderName,
              htmlFileId: item.htmlFileId,
              htmlFileName: item.htmlFileName,
              source: 'GOOGLE_DRIVE',
              updatedAt: item.updatedAt
            });
            records.push(parsed);
          } catch (fileErr) {
            console.warn('Could not fetch Drive history file:', item.htmlFileName, fileErr);
          }
        }
      }
    } catch (err) {
      if (err && err.message === 'NEEDS_CONFIG') {
        driveStatus = 'NOT_CONFIGURED';
      } else {
        driveStatus = 'ERROR';
        driveError = err ? err.message : String(err);
      }
    }

    // 2. Add locally saved matches from localStorage
    const localSaved = window.getLocalHistoryCache();
    for (const item of localSaved) {
      if (!records.some(r => r.folderName === item.folderName)) {
        records.push(item);
      }
    }

    // 3. Add local workspace box-score HTMLs (when running locally on localhost)
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      const workspaceItems = await window.discoverLocalWorkspaceHtmlFiles();
      for (const item of workspaceItems) {
        if (!records.some(r => r.htmlFileName === item.htmlFileName)) {
          records.push(item);
        }
      }
    }

    // Sort newest first
    records.sort((a, b) => (b.sortTime || 0) - (a.sortTime || 0));

    return { records, driveStatus, driveError };
  };

  /**
   * Aggregates Team & Player Track Records across filtered matches (for View 2)
   */
  window.aggregateHistoryStats = function(records) {
    // Chronological order (oldest -> newest) for trend charts
    const chrono = [...records].sort((a, b) => (a.sortTime || 0) - (b.sortTime || 0));

    let wins = 0, losses = 0, draws = 0;
    let totalUs = 0, totalOpp = 0;
    let fgm = 0, fga = 0, fg3m = 0, fg3a = 0, ftm = 0, fta = 0;

    const playerMap = {};

    for (const rec of chrono) {
      if (rec.result === 'W') wins++;
      else if (rec.result === 'L') losses++;
      else draws++;

      totalUs += rec.ourScore;
      totalOpp += rec.oppScore;

      const t = rec.teamTotals || {};
      fgm += t.fgm || 0;
      fga += t.fga || 0;
      fg3m += t.fg3m || 0;
      fg3a += t.fg3a || 0;
      ftm += t.ftm || 0;
      fta += t.fta || 0;

      for (const p of (rec.players || [])) {
        if (!p.played) continue;
        const key = p.name.trim();
        if (!playerMap[key]) {
          playerMap[key] = {
            name: key,
            gp: 0,
            pts: 0, reb: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, to: 0, pf: 0,
            fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0,
            plusMinus: 0, min: 0,
            games: []
          };
        }
        const agg = playerMap[key];
        agg.gp += 1;
        agg.pts += p.pts || 0;
        agg.reb += p.reb || 0;
        agg.oreb += p.oreb || 0;
        agg.dreb += p.dreb || 0;
        agg.ast += p.ast || 0;
        agg.stl += p.stl || 0;
        agg.blk += p.blk || 0;
        agg.to += p.to || 0;
        agg.pf += p.pf || 0;
        agg.fgm += p.fgm || 0;
        agg.fga += p.fga || 0;
        agg.fg3m += p.fg3m || 0;
        agg.fg3a += p.fg3a || 0;
        agg.ftm += p.ftm || 0;
        agg.fta += p.fta || 0;
        agg.plusMinus += p.plusMinus || 0;
        agg.min += p.min || 0;
        agg.games.push({
          date: rec.gameDate || rec.folderName.slice(0, 10),
          opponent: rec.opponentName,
          pts: p.pts || 0,
          reb: p.reb || 0,
          ast: p.ast || 0,
          stl: p.stl || 0,
          fgm: p.fgm || 0,
          fga: p.fga || 0,
          plusMinus: p.plusMinus || 0
        });
      }
    }

    const gp = chrono.length;
    const players = Object.values(playerMap).map(p => ({
      ...p,
      ppg: p.gp > 0 ? (p.pts / p.gp).toFixed(1) : '0.0',
      rpg: p.gp > 0 ? (p.reb / p.gp).toFixed(1) : '0.0',
      apg: p.gp > 0 ? (p.ast / p.gp).toFixed(1) : '0.0',
      spg: p.gp > 0 ? (p.stl / p.gp).toFixed(1) : '0.0',
      bpg: p.gp > 0 ? (p.blk / p.gp).toFixed(1) : '0.0',
      fgPct: p.fga > 0 ? ((p.fgm / p.fga) * 100).toFixed(1) : '0.0',
      fg3Pct: p.fg3a > 0 ? ((p.fg3m / p.fg3a) * 100).toFixed(1) : '0.0',
      ftPct: p.fta > 0 ? ((p.ftm / p.fta) * 100).toFixed(1) : '0.0',
      avgPm: p.gp > 0 ? (p.plusMinus / p.gp).toFixed(1) : '0.0'
    })).sort((a, b) => parseFloat(b.ppg) - parseFloat(a.ppg));

    return {
      chrono,
      team: {
        gp,
        wins,
        losses,
        draws,
        ppg: gp > 0 ? (totalUs / gp).toFixed(1) : '0.0',
        oppg: gp > 0 ? (totalOpp / gp).toFixed(1) : '0.0',
        avgMargin: gp > 0 ? ((totalUs - totalOpp) / gp).toFixed(1) : '0.0',
        fgPct: fga > 0 ? ((fgm / fga) * 100).toFixed(1) : '0.0',
        fg3Pct: fg3a > 0 ? ((fg3m / fg3a) * 100).toFixed(1) : '0.0',
        ftPct: fta > 0 ? ((ftm / fta) * 100).toFixed(1) : '0.0'
      },
      players
    };
  };

  /**
   * Draws Team Score Trend Chart (Our Score vs Opponent Score across games)
   */
  window.renderHistoryTeamTrendCanvas = function(canvas, chronoRecords) {
    if (!canvas || !chronoRecords || chronoRecords.length === 0) return;
    const width = 760;
    const height = 300;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#071731';
    ctx.fillRect(0, 0, width, height);

    const padL = 44, padR = 24, padT = 38, padB = 56;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxScore = Math.max(
      ...chronoRecords.map(r => Math.max(r.ourScore, r.oppScore)),
      20
    );
    const yMax = Math.ceil((maxScore + 6) / 10) * 10;

    // Legend
    ctx.font = '700 13px -apple-system, sans-serif';
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(padL, 12, 12, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('Our Score', padL + 18, 22);

    ctx.fillStyle = '#f87171';
    ctx.fillRect(padL + 108, 12, 12, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('Opponent Score', padL + 126, 22);

    // Horizontal grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(203,213,225,0.8)';
    ctx.font = '600 11px -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (let v = 0; v <= yMax; v += 10) {
      const y = padT + plotH - (v / yMax) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillText(String(v), padL - 8, y + 4);
    }

    const n = chronoRecords.length;
    const getX = idx => n === 1 ? padL + plotW / 2 : padL + (idx / (n - 1)) * plotW;
    const getY = val => padT + plotH - (val / yMax) * plotH;

    // Draw Opponent Line
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    chronoRecords.forEach((r, i) => {
      const x = getX(i), y = getY(r.oppScore);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Draw Our Line
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 3;
    ctx.beginPath();
    chronoRecords.forEach((r, i) => {
      const x = getX(i), y = getY(r.ourScore);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Points & X-axis labels
    chronoRecords.forEach((r, i) => {
      const x = getX(i);
      const yUs = getY(r.ourScore);
      const yOpp = getY(r.oppScore);

      // Opp dot
      ctx.fillStyle = '#f87171';
      ctx.beginPath(); ctx.arc(x, yOpp, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fecaca';
      ctx.font = '700 11px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(r.oppScore), x, yOpp + 16);

      // Our dot
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.arc(x, yUs, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#bbf7d0';
      ctx.fillText(String(r.ourScore), x, yUs - 10);

      // Date + W/L label
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 11px -apple-system, sans-serif';
      const shortDate = (r.gameDate || `G${i + 1}`).replace(/\s+20\d\d/, '');
      ctx.fillText(shortDate, x, padT + plotH + 20);
      ctx.fillStyle = r.result === 'W' ? '#4ade80' : (r.result === 'L' ? '#f87171' : '#fde047');
      ctx.fillText(`${r.result} vs ${r.opponentName.slice(0, 12)}`, x, padT + plotH + 36);
    });
  };

  /**
   * Draws Individual Player Game-by-Game Track Record Chart (PTS bars + REB & AST lines)
   */
  window.renderHistoryPlayerTrendCanvas = function(canvas, playerAgg) {
    if (!canvas || !playerAgg || !playerAgg.games || playerAgg.games.length === 0) return;
    const games = playerAgg.games;
    const width = 760;
    const height = 280;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#071731';
    ctx.fillRect(0, 0, width, height);

    const padL = 40, padR = 24, padT = 38, padB = 52;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxVal = Math.max(
      ...games.map(g => Math.max(g.pts, g.reb, g.ast)),
      10
    );
    const yMax = Math.ceil((maxVal + 2) / 5) * 5;

    // Legend
    ctx.font = '700 12.5px -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.fillRect(padL, 12, 12, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('PTS', padL + 18, 22);

    ctx.fillStyle = '#4ade80';
    ctx.fillRect(padL + 66, 12, 12, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('REB', padL + 84, 22);

    ctx.fillStyle = '#ffd166';
    ctx.fillRect(padL + 132, 12, 12, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('AST', padL + 150, 22);

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(203,213,225,0.8)';
    ctx.font = '600 11px -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (let v = 0; v <= yMax; v += 5) {
      const y = padT + plotH - (v / yMax) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillText(String(v), padL - 8, y + 4);
    }

    const n = games.length;
    const slotW = plotW / Math.max(n, 1);
    const barW = Math.min(44, slotW * 0.45);
    const getX = i => padL + slotW * i + slotW / 2;
    const getY = val => padT + plotH - (val / yMax) * plotH;

    // PTS Bars
    games.forEach((g, i) => {
      const x = getX(i);
      const y = getY(g.pts);
      const h = padT + plotH - y;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x - barW / 2, y, barW, h);
      ctx.strokeRect(x - barW / 2, y, barW, h);

      ctx.fillStyle = '#e0f2fe';
      ctx.font = '800 12px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${g.pts}p`, x, y - 6);

      const shortDate = (g.date || `G${i + 1}`).replace(/\s+20\d\d/, '');
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 11px -apple-system, sans-serif';
      ctx.fillText(shortDate, x, padT + plotH + 18);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(g.opponent.slice(0, 12), x, padT + plotH + 34);
    });

    // REB line
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    games.forEach((g, i) => {
      const x = getX(i), y = getY(g.reb);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    games.forEach((g, i) => {
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.arc(getX(i), getY(g.reb), 4.5, 0, Math.PI * 2); ctx.fill();
    });

    // AST line
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    games.forEach((g, i) => {
      const x = getX(i), y = getY(g.ast);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    games.forEach((g, i) => {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(getX(i), getY(g.ast), 4.5, 0, Math.PI * 2); ctx.fill();
    });
  };
})();
