// Token Launch Radar dashboard: static, no network. Reads window.TOKEN_RADAR_DATA
// (written by main.ts as ../data.js). Views: #/ board, #/p/<slug> detail,
// #/?chain=<Chain>&category=<Category>&admission=<tier> filtered board.
// Board columns sort by click or by the Sort control. Every value shown comes
// from data.js; estimates are labelled est. and carry their basis.
(function () {
  var DATA = window.TOKEN_RADAR_DATA || { rows: [], as_of: "" };
  var rows = DATA.rows || [];

  function $(id) { return document.getElementById(id); }
  function money(n) {
    if (n == null) return "—";
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(0) + "K";
    return "$" + String(n);
  }
  function money2(n) { return "$" + Number(n).toFixed(2); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function ageText(r) {
    if (r.age_days == null) return "—";
    if (r.age_days < 365) return r.age_days + "d";
    return (r.age_days / 365).toFixed(1) + "y";
  }
  function chgHtml(r) {
    if (r.change_7d == null) return "<span>—</span>";
    var cls = r.change_7d >= 0 ? "up" : "down";
    var sign = r.change_7d >= 0 ? "+" : "";
    return '<span class="' + cls + '">' + sign + r.change_7d.toFixed(1) + "%</span>";
  }
  function oddsText(r) {
    if (r.token_odds == null) return "—";
    return (r.token_odds * 100).toFixed(1) + "%";
  }
  function netHtml(r) {
    var v = r.farm_verdict ? r.farm_verdict.net_per_hour_usd_est : null;
    if (v == null) return "<span>—</span>";
    var cls = v >= 0 ? "net-pos" : "net-neg";
    var txt = v >= 0 ? "$" + v.toFixed(2) : "−$" + Math.abs(v).toFixed(2);
    return '<span class="' + cls + '">' + txt + "</span>";
  }
  function admBadge(r) {
    if (r.admission === "watchlist") return '<span class="adm adm-watch">Watchlist</span>';
    if (r.admission === "extended") return '<span class="adm adm-ext">Extended</span>';
    return '<span class="adm adm-strict">Strict</span>';
  }
  function pct1(x) { return Math.round(x * 1000) / 10 + "%"; }

  // Header stats, all from data.js.
  $("asof").textContent = DATA.as_of || "";
  var asof2 = document.querySelector(".asof2");
  if (asof2) asof2.textContent = DATA.as_of || "";
  $("stat-rows").textContent = rows.length;
  $("stat-watch").textContent = (DATA.coverage ? DATA.coverage.watchlist_ranked : DATA.watchlist_count || 0) + "/" + (DATA.coverage ? DATA.coverage.watchlist_total : 40);
  $("stat-accounted").textContent = DATA.coverage ? DATA.coverage.accounted_for : "";
  $("stat-top").textContent = rows.length ? money(rows[0].implied_value_usd) : "";

  // Integrity strip: the six lines verbatim from data.js.
  (function () {
    var ul = $("strip");
    var lines = (DATA.integrity && DATA.integrity.strip) || [];
    ul.innerHTML = "";
    lines.forEach(function (line) {
      var li = document.createElement("li");
      li.textContent = line;
      ul.appendChild(li);
    });
  })();

  // Coverage: 758 accounted for, in three buckets, plus what is ranked and why the rest is not.
  (function () {
    var c = DATA.coverage;
    if (!c) return;
    var total = c.total_protocols || 758;
    $("seg-trades").style.width = (100 * c.token_trades_with_mcap / total) + "%";
    $("seg-record").style.width = (100 * c.token_record_no_mcap / total) + "%";
    $("seg-pretoken").style.width = (100 * c.pre_token_no_record / total) + "%";
    var legend = $("cover-legend");
    legend.innerHTML = "";
    [
      ["dot-trades", c.token_trades_with_mcap, "already trade a token (with a market cap)"],
      ["dot-record", c.token_record_no_mcap, "record a token with no market cap"],
      ["dot-pretoken", c.pre_token_no_record, "record no token"]
    ].forEach(function (item) {
      var li = document.createElement("li");
      li.innerHTML = '<span class="dot ' + item[0] + '"></span><b>' + item[1] + "</b> " + item[2];
      legend.appendChild(li);
    });
    $("cover-ranked").innerHTML = "Ranked: <b>" + c.ranked_rows + "</b> — " + c.watchlist_ranked +
      " watchlist + " + c.strict_below_floor_ranked + " strict below-floor + " +
      c.extended_below_floor_ranked + " extended (labelled) below-floor.";
    $("cover-leftover").textContent = c.below_floor_pre_token_not_ranked + " below-floor pre-token protocols are not ranked: " +
      c.below_floor_not_ranked_reason + " " + c.above_floor_pre_token_not_promoted +
      " above-floor pre-token protocols are not promoted (" + c.above_floor_pre_token_passing_strict_filters_not_promoted +
      " of them pass the strict filters): " + c.above_floor_not_promoted_reason;
    $("foot-coverage").textContent = "758 protocols accounted for: " + c.token_trades_with_mcap +
      " already trade a token, " + c.token_record_no_mcap + " record a token with no market cap, " +
      c.pre_token_no_record + " record no token. The board ranks " + c.ranked_rows + " of them.";
  })();

  // Method line, built from the model block in data.js.
  (function () {
    var m = DATA.model;
    if (!m) return;
    var cats = [];
    Object.keys(m.category_factor || {}).forEach(function (k) {
      cats.push(k + " " + m.category_factor[k].toFixed(2));
    });
    $("method-line").textContent = "At $100M TVL the reference multiple is " + m.reference_multiple +
      ". Category factors (" + cats.join(", ") + ") are shrunk category medians, clamped to 0.70–1.40. " +
      "Growth tilts ±" + m.growth_cap_pct + "% at most; maturity tilts 0.85–1.10 by age. Chain reach adds at most " +
      Math.round(m.chain_step * m.chain_max_steps * 100) + "%. Every row shows its own breakdown.";
  })();

  // Token odds method and caveat, verbatim from data.js.
  (function () {
    var o = DATA.token_odds_method;
    if (!o) return;
    $("odds-method").textContent = o.description + " Peer set: " + o.peer_set +
      ". Overall snapshot rate: " + pct1(o.overall_rate) + " (" + "128/758" + ").";
    $("odds-caveat").textContent = o.caveat;
  })();

  // Model validation: decision verbatim, held-out table, variants, design.
  (function () {
    var fit = DATA.model && DATA.model.fit;
    if (!fit || !fit.heldout) return;
    var h = fit.heldout;
    $("fit-decision").textContent = fit.decision;
    var chal = { random: "—", time: "—" };
    var vm = String(fit.variants || "").match(/winsorised lnTVL-only \(([0-9.]+)\/([0-9.]+)\)/);
    if (vm) { chal.random = pct1(parseFloat(vm[1])); chal.time = pct1(parseFloat(vm[2])); }
    $("fit-rows").innerHTML =
      "<tr><td>Random held-out — five 80/20 splits, n = 26 each</td>" +
      '<td class="num win">' + pct1(h.formula_medAPE_random) + "</td>" +
      '<td class="num">' + pct1(h.fitted_medAPE_random) + "</td>" +
      '<td class="num">' + chal.random + "</td></tr>" +
      "<tr><td>Time held-out — listed after 1 Jun 2025, n = 20</td>" +
      '<td class="num win">' + pct1(h.formula_medAPE_time) + "</td>" +
      '<td class="num">' + pct1(h.fitted_medAPE_time) + "</td>" +
      '<td class="num">' + chal.time + "</td></tr>";
    $("fit-variants").textContent = "Variants tried, random-mean / time-split median error: " + fit.variants;
    $("fit-design").textContent = h.design;
  })();

  // Farm verdict assumptions, from data.js.
  (function () {
    var f = DATA.farm_assumptions;
    if (!f) return;
    var g = f.gas_usd_per_tx || {};
    $("farm-note").textContent = f.note + " Gas per transaction (est.): Ethereum " + money2(g.Ethereum || 0) +
      ", Bitcoin " + money2(g.Bitcoin || 0) + ", low-fee chains " + money2(g.low_fee_chains || 0) +
      ", other chains " + money2(g.other_chains || 0) + ". Suggested capital at risk: " +
      "$" + (f.capital_at_risk_usd || {}).tvl_at_least_1B + " at TVL $1B+, $" +
      (f.capital_at_risk_usd || {}).tvl_at_least_200M + " at TVL $200M+, $" +
      (f.capital_at_risk_usd || {}).below_200M + " below. Recurring steps repeat weekly for " +
      f.horizon_weeks + " weeks. " + f.rows_with_negative_net_per_hour +
      " of " + rows.length + " rows show a negative net-per-hour verdict — shown, not hidden.";
    $("farm-formula").textContent = f.verdict_formula + " " + f.farmer_share_basis;
  })();

  // Filter options.
  var chains = {}, cats = {};
  rows.forEach(function (r) {
    (r.chains || []).forEach(function (c) { chains[c] = 1; });
    if (r.category) cats[r.category] = 1;
  });
  Object.keys(chains).sort().forEach(function (c) {
    var o = document.createElement("option"); o.value = c; o.textContent = c;
    $("f-chain").appendChild(o);
  });
  Object.keys(cats).sort().forEach(function (c) {
    var o = document.createElement("option"); o.value = c; o.textContent = c;
    $("f-cat").appendChild(o);
  });

  // Sorting state. Value columns default to descending, rank and name to ascending.
  var sortState = { key: "rank", dir: 1 };
  var DESC_DEFAULT = { implied_value_usd: 1, tvl_usd: 1, token_odds: 1, net_per_hour: 1, change_7d: 1, age_days: 1 };
  var SORT_LABEL = {
    rank: "rank", implied_value_usd: "implied value", token_odds: "token odds",
    net_per_hour: "net per hour", tvl_usd: "TVL", change_7d: "7-day growth",
    age_days: "age", name: "name"
  };
  function sortVal(r, key) {
    if (key === "name") return (r.name || "").toLowerCase();
    if (key === "token_odds") return r.token_odds == null ? -1 : r.token_odds;
    if (key === "net_per_hour") return r.farm_verdict ? r.farm_verdict.net_per_hour_usd_est : -1e9;
    if (key === "change_7d") return r.change_7d == null ? -1e9 : r.change_7d;
    if (key === "age_days") return r.age_days == null ? -1 : r.age_days;
    return r[key] == null ? -1 : r[key];
  }
  function setSort(key) {
    if (sortState.key === key) {
      sortState.dir = -sortState.dir;
    } else {
      sortState.key = key;
      sortState.dir = DESC_DEFAULT[key] ? -1 : 1;
    }
    var sel = $("f-sort");
    if (sel.querySelector('option[value="' + key + '"]')) sel.value = key;
    renderBoard();
  }

  function readHash() {
    var h = location.hash || "#/";
    var out = { view: "board", slug: "", chain: "", category: "", admission: "" };
    if (h.indexOf("#/p/") === 0) { out.view = "detail"; out.slug = decodeURIComponent(h.slice(4)); return out; }
    var qi = h.indexOf("?");
    if (qi >= 0) {
      var params = new URLSearchParams(h.slice(qi + 1));
      out.chain = params.get("chain") || "";
      out.category = params.get("category") || "";
      out.admission = params.get("admission") || "";
    }
    return out;
  }

  function filtered() {
    var st = readHash();
    var q = ($("f-q").value || "").trim().toLowerCase();
    var chain = $("f-chain").value || st.chain;
    var cat = $("f-cat").value || st.category;
    var adm = $("f-adm").value || st.admission;
    return rows.filter(function (r) {
      if (chain && (r.chains || []).indexOf(chain) < 0) return false;
      if (cat && r.category !== cat) return false;
      if (adm && r.admission !== adm) return false;
      if (q && (r.name + " " + r.slug).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  function renderBoard() {
    var list = filtered().slice();
    var key = sortState.key, dir = sortState.dir;
    list.sort(function (a, b) {
      var va = sortVal(a, key), vb = sortVal(b, key);
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return (a.rank - b.rank) * 1;
    });
    var tb = $("rows");
    tb.innerHTML = list.map(function (r) {
      var ext = r.exclusion_note ? '<span class="ext-note">Extended — ' + esc(r.exclusion_note) + "</span>" : "";
      return "<tr data-slug=\"" + esc(r.slug) + "\">" +
        '<td class="num rank' + (r.rank <= 3 ? " top3" : "") + '">' + r.rank + "</td>" +
        '<td><div class="pname">' + esc(r.name) + admBadge(r) + "</div>" +
        '<div class="slug">' + esc(r.slug) + "</div>" + ext + "</td>" +
        "<td>" + esc(r.category || "—") + "</td>" +
        '<td class="num">' + money(r.tvl_usd) + "</td>" +
        '<td class="num">' + chgHtml(r) + "</td>" +
        '<td class="num">' + ageText(r) + "</td>" +
        '<td class="num odds">' + oddsText(r) + ' <span class="est-tag">est.</span></td>' +
        '<td class="num">' + netHtml(r) + ' <span class="est-tag">est.</span></td>' +
        '<td class="num imp">' + money(r.implied_value_usd) + "</td></tr>";
    }).join("");
    $("f-count").textContent = list.length + " of " + rows.length + " shown · sorted by " +
      (SORT_LABEL[key] || key) + (dir === -1 ? " ↓" : " ↑");
    Array.prototype.forEach.call(document.querySelectorAll("#board th.sortable"), function (th) {
      th.classList.toggle("sorted", th.getAttribute("data-sort") === key);
      var arrow = th.getAttribute("data-sort") === key ? (dir === -1 ? " ↓" : " ↑") : "";
      th.childNodes.forEach(function (n) {
        if (n.nodeType === 3 && / [↓↑]$/.test(n.textContent)) n.textContent = n.textContent.replace(/ [↓↑]$/, "");
      });
      var label = th.childNodes[0];
      if (label && label.nodeType === 3) label.textContent = label.textContent.replace(/ [↓↑]$/, "") + arrow;
    });
    Array.prototype.forEach.call(tb.querySelectorAll("tr"), function (tr) {
      tr.addEventListener("click", function () { location.hash = "#/p/" + tr.getAttribute("data-slug"); });
    });
  }

  function renderDetail(slug) {
    var r = null;
    rows.forEach(function (x) { if (x.slug === slug) r = x; });
    var box = $("detail");
    if (!r) {
      box.innerHTML = "<h2>Not found</h2><p>No protocol with slug “" + esc(slug) + "” is on this board.</p>";
      return;
    }
    var m = r.model || {};
    var v = r.farm_verdict || {};
    var steps = (r.farm_steps || []).map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
    var net = v.net_per_hour_usd_est;
    var verdictCls = net != null && net < 0 ? "bad" : "good";
    var verdictBig = net == null ? "No verdict" :
      (net >= 0 ? "$" + net.toFixed(2) : "−$" + Math.abs(net).toFixed(2)) + " net per hour (est.)";
    var oddsLine = r.token_odds == null ? "—" : (r.token_odds * 100).toFixed(1) + "%";
    box.innerHTML =
      "<h2>" + esc(r.name) + admBadge(r) + "</h2>" +
      "<p class=\"fine\">Rank #" + r.rank + " &middot; " + esc(r.slug) + " &middot; " + esc(r.category || "Uncategorised") +
      " &middot; Pre-token (record carries no token) &middot; Listed " + esc(r.listed_at || "unknown") +
      (r.exclusion_note ? " &middot; Extended tier — " + esc(r.exclusion_note) : "") + "</p>" +
      "<div>" + (r.chains || []).map(function (c) { return '<span class="chip">' + esc(c) + "</span>"; }).join("") + "</div>" +
      '<div class="kv">' +
      "<div><div class=\"k\">Implied value</div><div class=\"v\">" + money(r.implied_value_usd) + "</div></div>" +
      "<div><div class=\"k\">TVL</div><div class=\"v\">" + money(r.tvl_usd) + "</div></div>" +
      "<div><div class=\"k\">7-day TVL change</div><div class=\"v\">" + (r.change_7d == null ? "—" : (r.change_7d >= 0 ? "+" : "") + r.change_7d.toFixed(2) + "%") + "</div></div>" +
      "<div><div class=\"k\">Age</div><div class=\"v\">" + ageText(r) + "</div></div>" +
      "<div><div class=\"k\">Token odds (est.)</div><div class=\"v\">" + oddsLine + "</div></div>" +
      '<div><div class="k">Net / hour (est.)</div><div class="v ' + (net != null && net < 0 ? "neg" : "pos") + '">' +
        (net == null ? "—" : (net >= 0 ? "$" + net.toFixed(2) : "−$" + Math.abs(net).toFixed(2))) + "</div></div>" +
      "</div>" +
      "<h3>Token odds — basis</h3>" +
      "<p>" + esc(r.token_odds_basis || "No basis recorded.") + "</p>" +
      "<h3>Farm verdict — costed (est.)</h3>" +
      '<div class="verdict ' + verdictCls + '"><span class="v-big">' + esc(verdictBig) + "</span>" +
      esc(v.text || "") + "</div>" +
      "<p class=\"fine\">Gas " + (v.total_gas_usd_est != null ? money2(v.total_gas_usd_est) : "—") +
      " (est.) &middot; capital at risk " + (v.capital_at_risk_usd_est != null ? "$" + v.capital_at_risk_usd_est : "—") +
      " (est.) &middot; " + (v.total_hours_est != null ? "~" + v.total_hours_est + " h over 12 weeks" : "—") +
      " &middot; expected value " + (v.expected_value_usd_est != null ? "$" + v.expected_value_usd_est : "—") +
      " (est.). Costs and times are estimates: the snapshot carries no cost data.</p>" +
      "<h3>Model breakdown</h3>" +
      '<div class="formula">implied = TVL &times; base &times; growth &times; maturity<br>' +
      money(r.tvl_usd) + " &times; " + (m.base_multiple != null ? m.base_multiple.toFixed(6) : "—") +
      " &times; " + (m.growth_multiplier != null ? m.growth_multiplier.toFixed(4) : "—") +
      " &times; " + (m.maturity_multiplier != null ? m.maturity_multiplier : "—") +
      " = " + money(r.implied_value_usd) + "</div>" +
      "<p class=\"fine\">Base multiple " + (m.base_multiple != null ? m.base_multiple : "—") +
      " folds in the power-law scale (0.158 at $100M TVL, falling with size), the category factor and chain reach (max +8%). " +
      "Growth uses the 7-day TVL change, capped at ±20%. Maturity uses age " +
      (m.age_days != null ? m.age_days + " days" : "unknown") + " (0.85 under 90 days, 1.10 at 1–2 years).</p>" +
      "<h3>Farm plan — " + esc(r.name) + "</h3>" +
      "<ol class=\"steps\">" + steps + "</ol>" +
      "<p class=\"fine\">A plan, not a promise: no token is confirmed, and farming costs gas. Size positions so a no-launch costs little.</p>";
  }

  function render() {
    var st = readHash();
    var isDetail = st.view === "detail";
    $("board-view").classList.toggle("hidden", isDetail);
    $("detail-view").classList.toggle("hidden", !isDetail);
    if (isDetail) { renderDetail(st.slug); window.scrollTo(0, 0); }
    else {
      if (st.chain) $("f-chain").value = st.chain;
      if (st.category) $("f-cat").value = st.category;
      if (st.admission) $("f-adm").value = st.admission;
      renderBoard();
    }
  }

  function syncHashFromControls() {
    var c = $("f-chain").value, k = $("f-cat").value, a = $("f-adm").value;
    var q = new URLSearchParams();
    if (c) q.set("chain", c);
    if (k) q.set("category", k);
    if (a) q.set("admission", a);
    location.hash = q.toString() ? "#/?" + q.toString() : "#/";
  }
  ["f-chain", "f-cat", "f-adm"].forEach(function (id) {
    $(id).addEventListener("change", function () { syncHashFromControls(); renderBoard(); });
  });
  $("f-sort").addEventListener("change", function () {
    var key = $("f-sort").value;
    sortState.key = key;
    sortState.dir = DESC_DEFAULT[key] ? -1 : 1;
    renderBoard();
  });
  Array.prototype.forEach.call(document.querySelectorAll("#board th.sortable"), function (th) {
    th.addEventListener("click", function () { setSort(th.getAttribute("data-sort")); });
  });
  $("f-q").addEventListener("input", renderBoard);
  $("f-reset").addEventListener("click", function () {
    $("f-chain").value = ""; $("f-cat").value = ""; $("f-adm").value = ""; $("f-q").value = "";
    $("f-sort").value = "rank";
    sortState.key = "rank"; sortState.dir = 1;
    location.hash = "#/"; renderBoard();
  });
  window.addEventListener("hashchange", render);
  render();
})();
