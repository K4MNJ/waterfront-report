(function () {
  if (!/(^|\.)harbourridge\.com$/.test(location.hostname)) {
    alert(
      "Waterfront Trips Report: this bookmark must be clicked while you're on a harbourridge.com tab " +
      "(you're currently on \"" + location.origin + "\"). Go to harbourridge.com, make sure you're logged in, " +
      "then click this bookmark again."
    );
    return;
  }
  // Running the bookmark again replaces the open report.
  if (window.__hrTripsClose) {
    window.__hrTripsClose(true);
  } else if (window.__hrTripsPanel) {
    document.body.removeChild(window.__hrTripsPanel);
    window.__hrTripsPanel = null;
  }
  var CLUB_ID = 1039;
  var WATERFRONT_GROUP_CODE = "W";
  var TEAL = "#307D7E";

  function fmtDate(d) {
    return d.toLocaleDateString(undefined, { month: "numeric", day: "numeric", year: "numeric" });
  }
  function fmtDay(d) {
    return d.toLocaleDateString(undefined, { weekday: "long" });
  }
  function fmtTime(d) {
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  function fmtShort(d) {
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  function toYMD(d) {
    var y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function getDateRange(key) {
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    if (key === "thisWeek" || key === "nextWeek") {
      var sunday = new Date(today);
      sunday.setDate(today.getDate() - today.getDay());
      if (key === "nextWeek") sunday.setDate(sunday.getDate() + 7);
      var saturday = new Date(sunday);
      saturday.setDate(sunday.getDate() + 6);
      return { start: sunday, end: saturday, label: key === "thisWeek" ? "this week" : "next week" };
    }
    var year = today.getFullYear(), month = today.getMonth();
    if (key === "nextMonth") month += 1;
    var first = new Date(year, month, 1), last = new Date(year, month + 1, 0);
    return { start: first, end: last, label: key === "thisMonth" ? "this month" : "next month" };
  }

  // The calendar item's event id (CID) -- prefer a CID= in any URL field, then common id field names.
  function getCid(item) {
    for (var k in item) {
      if (typeof item[k] === "string") {
        var m = item[k].match(/[?&]CID=(\d+)/i);
        if (m) return m[1];
      }
    }
    var keys = ["calendarItemId", "calendarId", "cid", "CID", "eventId", "itemId", "id"];
    for (var i = 0; i < keys.length; i++) {
      if (item[keys[i]] != null && item[keys[i]] !== "") return item[keys[i]];
    }
    return null;
  }

  // Phones and other narrow screens get a full-screen view with one card per trip instead of the table.
  var NARROW = window.innerWidth < 640;
  var RANGES = [["thisWeek", "This week"], ["nextWeek", "Next week"], ["thisMonth", "This month"], ["nextMonth", "Next month"]];
  var rangeKey = "thisMonth";

  // Phone number as a tap-to-call link; on phones it's a large pill-shaped button.
  function telLink(phone) {
    var digits = phone.replace(/[^\d+]/g, "");
    var style = NARROW
      ? "display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border-radius:20px;background:#e2efef;" +
        "color:#1f5f60;font-weight:600;text-decoration:none;white-space:nowrap;font-variant-numeric:tabular-nums;"
      : "color:" + TEAL + ";text-decoration:none;font-weight:600;white-space:nowrap;";
    return '<a href="tel:' + esc(digits) + '" style="' + style + '">' + esc(phone) + "</a>";
  }

  var panel = document.createElement("div");
  panel.id = "hrTripsPanel";
  if (NARROW) {
    var iconBtn = "flex:none;width:44px;height:44px;border:none;background:none;color:#fff;font-size:1.3rem;cursor:pointer;border-radius:22px;";
    panel.style.cssText =
      "position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;display:flex;flex-direction:column;" +
      "background:#eef4f4;color:#1a1a1a;font-size:16px;line-height:1.35;text-align:left;-webkit-text-size-adjust:100%;" +
      "font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;";
    panel.innerHTML =
      '<div style="flex:none;background:' + TEAL + ';color:#fff;padding:calc(env(safe-area-inset-top, 0px) + 6px) 6px 12px 16px;">' +
      '<div style="display:flex;align-items:center;gap:2px;">' +
      '<strong style="flex:1;font-size:1.15rem;">Waterfront Trips</strong>' +
      '<button type="button" id="hrTripsRefresh" aria-label="Refresh" style="' + iconBtn + '">↻</button>' +
      '<button type="button" id="hrTripsClose" aria-label="Close" style="' + iconBtn + '">✕</button>' +
      "</div>" +
      '<div id="hrTripsRanges" role="group" aria-label="Date range" style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:6px 10px 0 0;">' +
      RANGES.map(function (rg) {
        return '<button type="button" data-range="' + rg[0] + '" style="min-height:40px;padding:4px 2px;border-radius:8px;' +
          'font:inherit;font-size:.82rem;font-weight:600;line-height:1.15;cursor:pointer;">' + rg[1] + "</button>";
      }).join("") +
      "</div></div>" +
      '<div style="flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;' +
      'padding:12px 12px calc(env(safe-area-inset-bottom, 0px) + 28px);">' +
      '<div id="hrTripsStatus" style="font-size:.85rem;margin:0 4px 10px;color:#536a6b;">Loading…</div>' +
      '<div id="hrTripsCards"></div>' +
      "</div>";
  } else {
    panel.style.cssText =
      "position:fixed;top:20px;right:20px;width:720px;max-width:92vw;max-height:85vh;overflow:auto;padding:16px;" +
      "background:#fff;border:1px solid #ccc;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.25);text-align:left;line-height:1.35;" +
      "z-index:2147483647;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#1a1a1a;";
    panel.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
      '<strong style="font-size:1.05rem;">Waterfront Trips Report</strong>' +
      '<button id="hrTripsClose" aria-label="Close" style="border:none;background:none;font-size:1.1rem;cursor:pointer;color:#1a1a1a;">✕</button>' +
      "</div>" +
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">' +
      '<label for="hrTripsRange" style="font-size:.85rem;">Range:</label>' +
      '<select id="hrTripsRange" style="font-size:.85rem;padding:5px 8px;">' +
      RANGES.map(function (rg) {
        return '<option value="' + rg[0] + '"' + (rg[0] === rangeKey ? " selected" : "") + ">" + rg[1] + "</option>";
      }).join("") +
      "</select>" +
      '<button id="hrTripsRefresh" style="font-size:.85rem;padding:5px 10px;background:' + TEAL + ';color:#fff;border:none;border-radius:4px;cursor:pointer;">Refresh</button>' +
      "</div>" +
      '<div id="hrTripsStatus" style="font-size:.85rem;margin-bottom:8px;color:#666;">Loading…</div>' +
      '<table id="hrTripsTable" style="width:100%;border-collapse:collapse;display:none;">' +
      "<thead><tr>" +
      '<th style="text-align:left;padding:6px;background:' + TEAL + ';color:#fff;">Date</th>' +
      '<th style="text-align:left;padding:6px;background:' + TEAL + ';color:#fff;">Day</th>' +
      '<th style="text-align:left;padding:6px;background:' + TEAL + ';color:#fff;">Departs</th>' +
      '<th style="text-align:left;padding:6px;background:' + TEAL + ';color:#fff;">Location</th>' +
      '<th style="text-align:left;padding:6px;background:' + TEAL + ';color:#fff;">Headcount</th>' +
      '<th style="text-align:left;padding:6px;background:' + TEAL + ';color:#fff;"></th>' +
      "</tr></thead>" +
      '<tbody id="hrTripsBody"></tbody>' +
      "</table>";
  }
  document.body.appendChild(panel);
  window.__hrTripsPanel = panel;

  // On phones the report covers the page: stop the page scrolling behind it, and let the
  // Back button/gesture close the report instead of leaving the page.
  var savedOverflow = document.documentElement.style.overflow;
  var pushedHistory = false;
  function onPopState() { closePanel(true); }
  if (NARROW) {
    document.documentElement.style.overflow = "hidden";
    try {
      if (!(history.state && history.state.hrTrips)) history.pushState({ hrTrips: true }, "");
      pushedHistory = true;
      window.addEventListener("popstate", onPopState);
    } catch (e) {}
  }
  function closePanel(keepHistory) {
    if (panel.parentNode) panel.parentNode.removeChild(panel);
    document.documentElement.style.overflow = savedOverflow;
    window.removeEventListener("popstate", onPopState);
    window.__hrTripsPanel = null;
    window.__hrTripsClose = null;
    if (pushedHistory && !keepHistory && history.state && history.state.hrTrips) history.back();
  }
  window.__hrTripsClose = closePanel;
  document.getElementById("hrTripsClose").addEventListener("click", function () { closePanel(false); });

  // ---- Weak signal and stale sign-in ----
  // Requests give up after 20 seconds instead of hanging on a weak connection.
  var TIMEOUT_MS = 20000;
  function withTimeout(promise) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error("no response (weak signal?)")); }, TIMEOUT_MS);
      promise.then(function (v) { clearTimeout(timer); resolve(v); }, function (e) { clearTimeout(timer); reject(e); });
    });
  }
  function timedFetch(url, opts) {
    var ctl = window.AbortController ? new AbortController() : null;
    opts = opts || {};
    if (ctl) {
      opts.signal = ctl.signal;
      setTimeout(function () { ctl.abort(); }, TIMEOUT_MS);
    }
    return fetch(url, opts).catch(function (err) {
      throw new Error(err && err.name === "AbortError" ? "no response (weak signal?)" : "no connection");
    });
  }
  function authError() {
    var e = new Error("your Harbour Ridge sign-in has expired");
    e.auth = true;
    return e;
  }
  function looksLikeAuth(err) {
    return !!(err && (err.auth || /\b40[13]\b|unauthori[sz]ed|forbidden/i.test(String(err.message || err))));
  }
  // A page left open for a long time can hold an expired sign-in. Loading a harbourridge.com page
  // in a hidden frame lets the site renew it (when the site still remembers you), before one retry.
  function refreshSession() {
    return new Promise(function (resolve) {
      var frame = document.createElement("iframe");
      var finished = false;
      var finish = function () {
        if (finished) return;
        finished = true;
        setTimeout(function () {
          if (frame.parentNode) frame.parentNode.removeChild(frame);
          resolve();
        }, 1500);
      };
      frame.style.display = "none";
      frame.src = location.href.split("#")[0];
      frame.addEventListener("load", finish);
      setTimeout(finish, TIMEOUT_MS);
      panel.appendChild(frame);
    });
  }
  // "Sign in again" reloads the page, which takes you to the club's sign-in if you were signed out.
  function signInButton() {
    return ' <button type="button" data-signin style="margin-left:4px;padding:' + (NARROW ? "8px 14px" : "3px 8px") +
      ';border-radius:' + (NARROW ? "8px" : "4px") + ";border:none;background:" + TEAL +
      ';color:#fff;font:inherit;font-weight:600;cursor:pointer;">Sign in again</button>';
  }
  panel.addEventListener("click", function (e) {
    if (!e.target.closest || !e.target.closest("[data-signin]")) return;
    closePanel(false);
    setTimeout(function () { location.reload(); }, 150);
  });

  // The registrants API needs the site's authTokens/http helpers. They exist on event pages; on any
  // other harbourridge.com page, load an event page in a hidden iframe and borrow them from there.
  // `fresh` throws away the borrowed helpers and loads a new frame (used when a request failed).
  var apiPromise = null;
  var apiFrame = null;
  function getApi(cid, fresh) {
    if (fresh) {
      if (apiFrame && apiFrame.parentNode) apiFrame.parentNode.removeChild(apiFrame);
      apiFrame = null;
      apiPromise = null;
    } else if (window.authTokens && window.http) {
      return Promise.resolve(window);
    }
    if (apiPromise) return apiPromise;
    apiPromise = new Promise(function (resolve, reject) {
      var frame = apiFrame = document.createElement("iframe");
      frame.style.display = "none";
      frame.src = "/club/scripts/calendar/View_Club_CalendarItem.asp?CID=" + encodeURIComponent(cid) + "&NS=MYLOCKER";
      frame.addEventListener("load", function () {
        var tries = 0;
        var timer = setInterval(function () {
          var w = frame.contentWindow;
          if (w && w.authTokens && w.http) {
            clearInterval(timer);
            resolve(w);
          } else if (++tries > 40) {
            clearInterval(timer);
            reject(new Error("couldn't load harbourridge.com's sign-in helpers (are you logged in?)"));
          }
        }, 250);
      });
      panel.appendChild(frame);
    });
    apiPromise.catch(function () { apiPromise = null; });
    return apiPromise;
  }

  function loadRegistrantsOnce(cid, fresh) {
    return withTimeout(getApi(cid, fresh).then(function (w) {
      return w.authTokens.getMemberAuthTokenAsync().then(function (token) {
        return w.http.getAsync("/api/v1/EventRegistration/" + cid + "/registrants?includeWaitlist=true", token);
      });
    }));
  }
  // If the first try fails (often a stale sign-in token), retry once with freshly loaded helpers.
  // With no signal at all there's no point retrying.
  function loadRegistrants(cid) {
    return loadRegistrantsOnce(cid, false).catch(function (err) {
      if (isNetworkError(err)) throw err;
      return loadRegistrantsOnce(cid, true).catch(function (err2) {
        throw navigator.onLine === false ? new Error("no connection") : err2;
      });
    });
  }
  function isNetworkError(err) {
    return navigator.onLine === false || err instanceof TypeError ||
      /failed to fetch|network|no connection|weak signal|load failed/i.test(String(err && err.message || err));
  }

  // Registrant rows carry no phone numbers, but each member's userId is their directory profile's UID.
  // Read the Mobile/Cell number from that profile. Requests are queued one at a time and cached per user.
  var phoneCache = {};
  var phoneQueue = Promise.resolve();
  function lookupPhone(userId) {
    if (phoneCache[userId]) return phoneCache[userId];
    phoneCache[userId] = phoneQueue = phoneQueue.then(function () {
      return timedFetch("/club/scripts/member/member_profile.asp?NS=MYLOCKER&UID=" + encodeURIComponent(userId), { credentials: "include" })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.text();
        })
        .then(function (html) {
          var doc = new DOMParser().parseFromString(html, "text/html");
          var text = doc.body ? doc.body.textContent.replace(/\s+/g, " ") : "";
          var m = text.match(/(?:Mobile|Cell)(?: Phone)?\s*:\s*(\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4})/i) ||
            text.match(/(?:Home )?Phone\s*:\s*(\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4})/i);
          return m ? m[1].trim() : "";
        })
        .catch(function () { return ""; });
    });
    return phoneCache[userId];
  }

  function renderMembers(cell, resp) {
    var regs = (resp.registrants || []).filter(function (r) { return !r.isOnWaitlist; });
    var empty = NARROW ? "padding:12px 14px;color:#536a6b;font-size:.9rem;" : "font-size:.85rem;color:#666;";
    if (regs.length === 0) {
      cell.innerHTML = '<div style="' + empty + '">No one is registered for this trip yet.</div>';
      return;
    }
    var regId = function (r) { return r.registrationId != null ? r.registrationId : r.id; };
    // Title (Mr., Mrs., Dr., ...) from the registration, when there is one.
    var fullName = function (r) {
      return [r.userTitle, r.firstName, r.lastName].map(function (s) { return (s || "").trim(); }).filter(Boolean).join(" ");
    };
    var bookers = regs.filter(function (r) { return r.registrantType === "B" && r.linkedRegistrationId == null; });
    var ordered = [];
    bookers.forEach(function (b) {
      ordered.push({ r: b, booker: true });
      regs.forEach(function (r) {
        if (r !== b && r.linkedRegistrationId != null && r.linkedRegistrationId === regId(b)) ordered.push({ r: r, booker: false });
      });
    });
    regs.forEach(function (r) {
      if (!ordered.some(function (o) { return o.r === r; })) ordered.push({ r: r, booker: false });
    });
    var summary = bookers.length + " part" + (bookers.length === 1 ? "y" : "ies") + " · " +
      (resp.totalHeadCount != null ? resp.totalHeadCount : "?") + " people (waitlist excluded)";

    var pending = '<span style="color:#999;font-size:.85rem;">looking up…</span>';
    var html;
    if (NARROW) {
      html = "";
      ordered.forEach(function (o, idx) {
        html +=
          '<div style="display:flex;align-items:center;gap:10px;min-height:48px;padding:8px 14px 8px ' + (o.booker ? "14px" : "30px") + ";" +
          'border-top:1px solid #e6eded;">' +
          '<div style="flex:1;min-width:0;">' +
          '<div style="' + (o.booker ? "font-weight:700;" : "") + 'overflow-wrap:anywhere;">' + esc(fullName(o.r)) + "</div>" +
          (o.booker ? '<div style="font-size:.8rem;color:#536a6b;">Party of ' + esc(o.r.headCount) + "</div>" : "") +
          "</div>" +
          '<span data-phone="' + idx + '" style="flex:none;">' + (o.r.userId ? pending : '<span style="color:#999;">—</span>') + "</span>" +
          "</div>";
      });
      html += '<div style="padding:8px 14px 12px;border-top:1px solid #e6eded;font-size:.8rem;color:#536a6b;">' + summary + "</div>";
    } else {
      var td = 'style="padding:4px 6px;border-bottom:1px solid #eee;font-size:.85rem;"';
      html =
        '<table style="width:100%;border-collapse:collapse;background:#f7fafa;">' +
        '<thead><tr><th style="text-align:left;padding:4px 6px;font-size:.8rem;color:#555;">Name</th>' +
        '<th style="text-align:left;padding:4px 6px;font-size:.8rem;color:#555;">Party</th>' +
        '<th style="text-align:left;padding:4px 6px;font-size:.8rem;color:#555;">Phone</th></tr></thead><tbody>';
      ordered.forEach(function (o, idx) {
        var name = fullName(o.r);
        html +=
          "<tr>" +
          "<td " + td + ">" + (o.booker ? "<strong>" + esc(name) + "</strong>" : '<span style="color:#888;">↳</span> ' + esc(name)) + "</td>" +
          "<td " + td + ">" + (o.booker ? esc(o.r.headCount) : "") + "</td>" +
          "<td " + td + ' data-phone="' + idx + '">' + (o.r.userId ? pending : "—") + "</td>" +
          "</tr>";
      });
      html += "</tbody></table>" +
        '<div style="font-size:.8rem;color:#666;margin-top:4px;">' + summary + "</div>";
    }
    cell.innerHTML = html;

    ordered.forEach(function (o, idx) {
      if (!o.r.userId) return;
      var phoneCell = cell.querySelector('[data-phone="' + idx + '"]');
      lookupPhone(o.r.userId).then(function (phone) {
        phoneCell.innerHTML = phone ? telLink(phone) : '<span style="color:#999;">—</span>';
      });
    });
  }

  // Shows/hides a trip's member list. `trip.attach()` puts a new list container in place and returns
  // the element to render into; the container is kept on `trip.detail` for later toggles.
  // `trip.labels` holds the button text for each state.
  function toggleMembers(btn, trip, item) {
    var labels = trip.labels;
    if (trip.detail && trip.detail.getAttribute("data-failed")) {
      trip.detail.parentNode.removeChild(trip.detail);
      trip.detail = null;
    }
    if (trip.detail) {
      var hidden = trip.detail.style.display === "none";
      trip.detail.style.display = hidden ? "" : "none";
      btn.textContent = hidden ? labels.hide : labels.show;
      btn.setAttribute("aria-expanded", hidden ? "true" : "false");
      return;
    }
    var cell = trip.attach();
    var detail = trip.detail;
    var note = NARROW ? "padding:12px 14px;font-size:.9rem;" : "font-size:.85rem;";
    cell.innerHTML = '<div style="' + note + 'color:#666;">Loading members…</div>';
    btn.textContent = labels.hide;
    btn.setAttribute("aria-expanded", "true");

    var cid = getCid(item);
    if (!cid) {
      cell.innerHTML = '<div style="' + note + 'color:#b3261e;">Couldn\'t find this trip\'s event id. Calendar fields: ' +
        esc(Object.keys(item).join(", ")) + "</div>";
      return;
    }
    loadRegistrants(cid)
      .then(function (resp) {
        renderMembers(cell, resp || {});
      })
      .catch(function (err) {
        var auth = looksLikeAuth(err);
        var why = auth ? "Your Harbour Ridge sign-in has expired." : isNetworkError(err) ? "No connection." :
          "Couldn't load members: " + esc(err && err.message ? err.message : err) + ".";
        cell.innerHTML = '<div style="' + note + 'color:#b3261e;">' + why + (auth ? signInButton() : "") + "</div>";
        detail.setAttribute("data-failed", "1");
        btn.textContent = labels.retry;
      });
  }

  function addTableRow(body, item, start) {
    var tr = document.createElement("tr");
    tr.innerHTML =
      '<td style="padding:6px;border-bottom:1px solid #eee;">' + fmtDate(start) + "</td>" +
      '<td style="padding:6px;border-bottom:1px solid #eee;">' + fmtDay(start) + "</td>" +
      '<td style="padding:6px;border-bottom:1px solid #eee;">' + fmtTime(start) + "</td>" +
      '<td style="padding:6px;border-bottom:1px solid #eee;">' + (item.locationDesc || "") + "</td>" +
      '<td style="padding:6px;border-bottom:1px solid #eee;font-weight:600;">' + (item.totalHeadCount != null ? item.totalHeadCount : "—") + "</td>" +
      '<td style="padding:6px;border-bottom:1px solid #eee;text-align:right;">' +
      '<button type="button" style="font-size:.8rem;padding:3px 8px;background:#fff;color:' + TEAL + ';border:1px solid ' + TEAL + ';border-radius:4px;cursor:pointer;">Members</button></td>';
    var trip = {
      detail: null,
      labels: { show: "Members", hide: "Hide", retry: "Retry" },
      attach: function () {
        var row = document.createElement("tr");
        var cell = document.createElement("td");
        cell.colSpan = 6;
        cell.style.cssText = "padding:6px 6px 12px 18px;border-bottom:1px solid #ddd;";
        row.appendChild(cell);
        tr.parentNode.insertBefore(row, tr.nextSibling);
        trip.detail = row;
        return cell;
      }
    };
    var btn = tr.querySelector("button");
    btn.addEventListener("click", function () { toggleMembers(btn, trip, item); });
    body.appendChild(tr);
  }

  function addCard(cards, item, start) {
    var count = item.totalHeadCount != null ? item.totalHeadCount : null;
    var card = document.createElement("div");
    card.style.cssText = "background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(22,41,42,.12);margin-bottom:12px;overflow:hidden;";
    card.innerHTML =
      '<div style="padding:14px 14px 12px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;">' +
      '<strong style="font-size:1.1rem;">' + esc(fmtDay(start)) + ", " + esc(fmtShort(start)) + "</strong>" +
      '<strong style="color:' + TEAL + ';white-space:nowrap;font-size:1.05rem;">' + esc(fmtTime(start)) + "</strong>" +
      "</div>" +
      '<div style="margin-top:4px;color:#536a6b;font-size:.92rem;">' + esc(item.locationDesc || "") +
      (item.locationDesc ? " · " : "") + '<strong style="color:#1a1a1a;">' + (count != null ? esc(count) : "—") + "</strong> " +
      (count === 1 ? "person" : "people") + "</div>" +
      "</div>" +
      '<button type="button" aria-expanded="false" style="display:block;width:100%;min-height:48px;border:none;border-top:1px solid #e6eded;' +
      "background:#f7fafa;color:" + TEAL + ';font:inherit;font-weight:600;cursor:pointer;">Show members</button>';
    var trip = {
      detail: null,
      labels: { show: "Show members", hide: "Hide members", retry: "Try again" },
      attach: function () {
        var wrap = document.createElement("div");
        card.appendChild(wrap);
        trip.detail = wrap;
        return wrap;
      }
    };
    var btn = card.querySelector("button");
    btn.addEventListener("click", function () { toggleMembers(btn, trip, item); });
    cards.appendChild(card);
  }

  function showRangeChoice() {
    if (!NARROW) return;
    var chips = document.querySelectorAll("#hrTripsRanges button");
    for (var i = 0; i < chips.length; i++) {
      var on = chips[i].getAttribute("data-range") === rangeKey;
      chips[i].setAttribute("aria-pressed", on ? "true" : "false");
      chips[i].style.background = on ? "#fff" : "transparent";
      chips[i].style.color = on ? TEAL : "#fff";
      chips[i].style.border = "1px solid " + (on ? "#fff" : "rgba(255,255,255,.55)");
    }
  }

  function load() {
    var statusEl = document.getElementById("hrTripsStatus");
    var table = document.getElementById("hrTripsTable");
    var body = document.getElementById("hrTripsBody");
    var cards = document.getElementById("hrTripsCards");
    statusEl.style.color = NARROW ? "#536a6b" : "#666";
    statusEl.textContent = "Loading…";
    if (table) table.style.display = "none";
    if (body) body.innerHTML = "";
    if (cards) cards.innerHTML = "";
    showRangeChoice();

    var r = getDateRange(rangeKey);
    var key = rangeKey;
    var startDate = toYMD(r.start), endDate = toYMD(r.end);
    var span = NARROW ? fmtShort(r.start) + " – " + fmtShort(r.end) : startDate + " to " + endDate;
    var url =
      "https://harbourridge.com/api/ClubData/web/GetClubCalendar?navSection=MYLOCKER&memFacId=0&memFacCode=" +
      "&startDate=" + startDate + "&endDate=" + endDate +
      "&category=&categoryCode=&categoryGroup=&categoryGroupCode=" +
      "&diningOverride=false&eventOverride=false&clubId=" + CLUB_ID +
      "&registrationGroupIds=&registrationGroupCatIds=&categoryIds=";

    function getCalendar() {
      return timedFetch(url, { credentials: "include" }).then(function (res) {
        if (res.status === 401 || res.status === 403) throw authError();
        if (!res.ok) throw new Error("the calendar returned HTTP " + res.status);
        // Signed out, the site may answer with its sign-in page instead of data.
        if (!/json/i.test(res.headers.get("content-type") || "")) throw authError();
        return res.json();
      });
    }

    function show(trips) {
      if (key === "thisWeek" || key === "thisMonth") {
        var todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        trips = trips.filter(function (i) {
          var d = new Date(i.time);
          d.setHours(0, 0, 0, 0);
          return d >= todayStart;
        });
      }
      if (trips.length === 0) {
        statusEl.textContent = "No waterfront trips found for " + r.label + " (" + span + ").";
        return;
      }
      trips.forEach(function (item) {
        var start = new Date(item.time);
        if (NARROW) addCard(cards, item, start);
        else addTableRow(body, item, start);
      });
      if (!NARROW) table.style.display = "";
      statusEl.textContent = NARROW
        ? trips.length + " trip" + (trips.length === 1 ? "" : "s") + " · " + span
        : "Loaded " + trips.length + " trip(s) for " + r.label + " (" + span + ").";
    }

    getCalendar()
      .catch(function (err) {
        // Expired sign-in: let the site renew it, then try once more.
        if (!err.auth || key !== rangeKey) throw err;
        statusEl.textContent = "Renewing your sign-in…";
        return refreshSession().then(getCalendar);
      })
      .then(function (data) {
        if (key !== rangeKey) return;
        var trips = (data.calendarItems || [])
          .filter(function (i) { return i.categGroupCode === WATERFRONT_GROUP_CODE; })
          .sort(function (a, b) { return new Date(a.time) - new Date(b.time); });
        show(trips);
      })
      .catch(function (err) {
        if (key !== rangeKey) return;
        var auth = looksLikeAuth(err);
        var why = auth ? "Your Harbour Ridge sign-in has expired." : isNetworkError(err) ? "No connection." :
          "Couldn't reach Harbour Ridge (" + esc(err.message) + ").";
        statusEl.style.color = "#b3261e";
        statusEl.innerHTML = why + (auth ? signInButton() : NARROW ? " Tap ↻ to try again." : "");
      });
  }

  document.getElementById("hrTripsRefresh").addEventListener("click", load);
  if (NARROW) {
    document.getElementById("hrTripsRanges").addEventListener("click", function (e) {
      var chip = e.target.closest ? e.target.closest("button[data-range]") : null;
      if (!chip || chip.getAttribute("data-range") === rangeKey) return;
      rangeKey = chip.getAttribute("data-range");
      load();
    });
  } else {
    document.getElementById("hrTripsRange").addEventListener("change", function (e) {
      rangeKey = e.target.value;
      load();
    });
  }
  load();
})();
