/**
 * Google Apps Script Bridge for Basketball Scoreboard
 *
 * Folder 1 (Private Team & Player Rosters): Set ROSTER_FOLDER_ID below
 *   -> Contains "teams_rosters.json" (loaded ONCE at Pre-Game Setup)
 *
 * Folder 2 (Saved Match Results & Box Scores): 14BGvyAmc0jLTixB6bKnXpsGHAGuAfuS1
 *   -> Creates subfolder "2026Summer_B11_DD2_<Opponent>_<yyyymmddhhmmss>"
 *      or "2026Summer_B15_DD5_<Opponent>_<yyyymmddhhmmss>" (saved ONCE after the game)
 *
 * IMPORTANT: Use the Deployed Web App URL ending in "/exec" (NOT the "/edit" link):
 *   https://script.google.com/macros/s/AKfycb.../exec
 */

var ROSTER_FOLDER_ID = 'YOUR_PRIVATE_ROSTER_FOLDER_ID';
var RESULTS_FOLDER_ID = '14BGvyAmc0jLTixB6bKnXpsGHAGuAfuS1';
var SECRET_KEY = ''; // Optional: Set a secret key here (e.g. 'dunkers2026') and enter the same key in the app

function loadRosterFromFolder(rFolderId) {
  var rFolder = DriveApp.getFolderById(rFolderId || ROSTER_FOLDER_ID);
  var exactFiles = rFolder.getFilesByName('teams_rosters.json');
  var file = null;

  if (exactFiles.hasNext()) {
    file = exactFiles.next();
  } else {
    // Fallback: pick any .json file in the roster folder
    var allFiles = rFolder.getFiles();
    while (allFiles.hasNext()) {
      var candidate = allFiles.next();
      if (candidate.getName().toLowerCase().indexOf('.json') !== -1) {
        file = candidate;
        break;
      }
    }
  }

  if (!file) {
    throw new Error('No teams_rosters.json (or .json) file found in Google Drive folder ' + (rFolderId || ROSTER_FOLDER_ID));
  }

  var content = file.getBlob().getDataAsString('UTF-8');
  return JSON.parse(content);
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);

    if (SECRET_KEY && payload.secretKey !== SECRET_KEY) {
      return jsonResponse({ ok: false, error: 'Invalid Secret Key' });
    }

    // CONNECTION #1: Pre-Game Setup — Read teams_rosters.json from private roster folder
    if (payload.action === 'GET_ROSTERS') {
      var parsed = loadRosterFromFolder(payload.rosterFolderId || ROSTER_FOLDER_ID);
      return jsonResponse({
        ok: true,
        data: parsed
      });
    }

    // CONNECTION #2: Post-Game Save — Create timestamped folder & save HTML + JSON in 14BGvyAmc0jLTixB6bKnXpsGHAGuAfuS1
    if (payload.action === 'SAVE_MATCH') {
      var parentId = payload.parentFolderId || RESULTS_FOLDER_ID;
      var parentFolder = DriveApp.getFolderById(parentId);
      var subfolderName = payload.subfolderName || ('Match_' + payload.timestamp);
      var subfolder = parentFolder.createFolder(subfolderName);

      var htmlFileUrl = '';
      var uploadFiles = payload.files || [];
      for (var i = 0; i < uploadFiles.length; i++) {
        var f = uploadFiles[i];
        var created = subfolder.createFile(f.name, f.content, f.mimeType || 'text/plain');
        if (f.name.indexOf('.html') !== -1) {
          htmlFileUrl = created.getUrl();
        }
      }

      return jsonResponse({
        ok: true,
        subfolderId: subfolder.getId(),
        subfolderName: subfolder.getName(),
        folderUrl: subfolder.getUrl(),
        htmlFileUrl: htmlFileUrl
      });
    }

    // HISTORY VIEW: List all saved match subfolders, HTML files & JSON match data in 14BGvyAmc0jLTixB6bKnXpsGHAGuAfuS1
    if (payload.action === 'LIST_HISTORY') {
      var hParentId = payload.parentFolderId || RESULTS_FOLDER_ID;
      var hParent = DriveApp.getFolderById(hParentId);
      var items = [];

      // Check direct HTML files in parent folder as well as subfolders
      var directFiles = hParent.getFiles();
      while (directFiles.hasNext()) {
        var df = directFiles.next();
        if (df.getName().toLowerCase().indexOf('.html') !== -1) {
          items.push({
            id: df.getId(),
            folderName: df.getName().replace(/\.html$/i, ''),
            htmlFileId: df.getId(),
            htmlFileName: df.getName(),
            jsonFileId: null,
            updatedAt: df.getLastUpdated().toISOString()
          });
        }
      }

      var folders = hParent.getFolders();
      while (folders.hasNext()) {
        var sf = folders.next();
        var htmlFileId = null;
        var htmlFileName = null;
        var jsonFileId = null;
        var sfFiles = sf.getFiles();
        while (sfFiles.hasNext()) {
          var f2 = sfFiles.next();
          var fname = f2.getName();
          if (fname.toLowerCase().indexOf('.html') !== -1) {
            htmlFileId = f2.getId();
            htmlFileName = fname;
          } else if (fname.toLowerCase().indexOf('.json') !== -1) {
            jsonFileId = f2.getId();
          }
        }
        if (htmlFileId || jsonFileId) {
          items.push({
            id: sf.getId(),
            folderName: sf.getName(),
            htmlFileId: htmlFileId,
            htmlFileName: htmlFileName,
            jsonFileId: jsonFileId,
            updatedAt: sf.getLastUpdated().toISOString()
          });
        }
      }

      items.sort(function(a, b) {
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });

      return jsonResponse({ ok: true, items: items });
    }

    // HISTORY VIEW: Fetch HTML or JSON file content by Drive File ID
    if (payload.action === 'GET_HISTORY_FILE') {
      var targetFileId = payload.fileId;
      if (!targetFileId) {
        return jsonResponse({ ok: false, error: 'Missing fileId' });
      }
      var targetFile = DriveApp.getFileById(targetFileId);
      var textContent = targetFile.getBlob().getDataAsString('UTF-8');
      return jsonResponse({
        ok: true,
        fileId: targetFileId,
        fileName: targetFile.getName(),
        content: textContent
      });
    }

    return jsonResponse({ ok: false, error: 'Unknown action: ' + payload.action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.action === 'GET_ROSTERS') {
      if (SECRET_KEY && e.parameter.secretKey !== SECRET_KEY) {
        return jsonResponse({ ok: false, error: 'Invalid Secret Key' });
      }
      var parsed = loadRosterFromFolder(e.parameter.rosterFolderId || ROSTER_FOLDER_ID);
      return jsonResponse({ ok: true, data: parsed });
    }
    return jsonResponse({
      ok: true,
      status: 'Basketball Scoreboard Google Drive Bridge is active',
      rosterFolderId: ROSTER_FOLDER_ID,
      resultsFolderId: RESULTS_FOLDER_ID
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
