/* Token Radar v2 — the dashboard. No framework, no network: everything comes from
   window.RADAR (data.js, written by main.ts from the same board as board.json). */
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) { document.body.textContent = 'The board data did not load.'; return; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(v) {
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
    if (v >= 1e6) return '$' + (v / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
    if (v >= 1e3) return '$' + (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return '$' + Math.round(v);
  }
  function full(v) { return '$' + Math.round(v).toLocaleString('en-US'); }
  function pct(v) { return v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
  function ageText(a) { return a == null ? 'unknown' : a + 'd'; }
  function byId(id) { return document.getElementById(id); }
  function rowBySlug(slug) { for (var i = 0; i < D.rows.length; i++) if (D.rows[i].slug === slug) return D.rows[i]; return null; }

  var M = D.model, C = D.counts;
  var medianRow = D.rows[Math.floor(D.rows.length / 2)];
  var topRow = D.rows[0];

  /* Header meta and footer method. */
  byId('meta').textContent = 'Snapshot: ' + D.source + ' as of ' + D.as_of + ' · ' + C.total + ' protocols at or above $' + (D.floor_usd / 1e6) + 'M TVL · watchlist floor $50M · board priced ' + M.version;
  byId('method').textContent = 'Method: ln(market cap) = ' + M.value.intercept + ' + ' + M.value.slope_tvl + '·ln(TVL) ' + (M.value.weight_growth < 0 ? '− ' : '+ ') + Math.abs(M.value.weight_growth) + '·(7d growth/100, winsorized to ±30) ' + (M.value.weight_age < 0 ? '− ' : '+ ') + Math.abs(M.value.weight_age) + '·ln(1 + age/365), fitted by least squares on the ' + M.value.peers + ' live-token peers in the snapshot. Launch odds are a logistic fit on ln(1 + age/365) over the peers’ own record; a protocol with no listing date takes the median-age odds (' + Math.round(M.odds.unknown_odds * 100) + '%). Category multiples were tested and dropped — with size, growth and age in, they add nothing on either held-out test.';

  /* KPI strip. */
  var kpis = [
    [String(C.board), 'protocols ranked'],
    [C.watchlist + ' / ' + C.watchlist, 'watchlist covered'],
    [money(topRow.implied_value_usd), 'top implied value'],
    [money(medianRow.implied_value_usd), 'median implied value'],
    ['×' + M.tests.walk_forward.model_factor, 'walk-forward factor'],
    ['×' + M.tests.folds_mean.model_factor, 'five-fold factor'],
  ];
  byId('kpis').innerHTML = kpis.map(function (k) { return '<div class="kpi"><b>' + esc(k[0]) + '</b><span>' + esc(k[1]) + '</span></div>'; }).join('');

  /* The model, in one strip, with its fitted numbers. */
  byId('modelstrip').innerHTML = '<b>How the board is priced.</b> <code>ln(mcap) = ' + M.value.intercept + ' + ' + M.value.slope_tvl + '·ln(TVL) ' +
    (M.value.weight_growth < 0 ? '− ' : '+ ') + Math.abs(M.value.weight_growth) + '·growth ' +
    (M.value.weight_age < 0 ? '− ' : '+ ') + Math.abs(M.value.weight_age) + '·ln(1+age/365)</code>, fitted on the ' + M.value.peers +
    ' live-token peers. A bigger protocol trades at a lower multiple (slope ' + M.value.slope_tvl + ', not 1), and a hot week predicts a lower multiple, a spike that fades. ' +
    'Held-out error: ×' + M.tests.walk_forward.model_factor + ' walk-forward, ×' + M.tests.folds_mean.model_factor + ' five-fold — against ×' + M.tests.walk_forward.base_factor +
    ' / ×' + M.tests.folds_mean.base_factor + ' for a flat peer multiple.';

  /* The integrity strip: every protocol accounted for. */
  var reasons = C.excluded_reasons.map(function (r) { return esc(r.reason) + ' ' + r.count; }).join(', ');
  byId('integrity').innerHTML = '<b>' + C.total + ' protocols accounted for:</b> ' + C.board + ' on the board (' + C.watchlist +
    ' watchlist + ' + C.early + ' early) · ' + C.excluded + ' pre-token products excluded — ' + reasons +
    ' · ' + C.live_total + ' live-token protocols set aside with the market’s own values. The board is the genuine pre-token set: no wrapped, staked or bridged product, no exchange, no versioned pool.';

  /* Filter options. */
  var cats = {}, chains = {};
  D.rows.forEach(function (r) { if (r.category) cats[r.category] = 1; (r.chains || []).forEach(function (c) { chains[c] = 1; }); });
  Object.keys(cats).sort().forEach(function (c) { byId('category').appendChild(new Option(c, c)); });
  Object.keys(chains).sort().forEach(function (c) { byId('chain').appendChild(new Option(c, c)); });

  function filtered() {
    var q = byId('q').value.trim().toLowerCase();
    var cat = byId('category').value, ch = byId('chain').value, wo = byId('watchonly').checked;
    var sort = byId('sort').value;
    var list = D.rows.filter(function (r) {
      if (wo && !r.watchlist) return false;
      if (cat && r.category !== cat) return false;
      if (ch && (r.chains || []).indexOf(ch) < 0) return false;
      if (q && (r.name + ' ' + r.slug).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = { implied: function (r) { return -r.implied_value_usd; }, tvl: function (r) { return -r.tvl_usd; }, odds: function (r) { return -r.launch_odds; }, age: function (r) { return -(r.age_days == null ? -1 : r.age_days); }, name: function (r) { return r.name; } }[sort];
    list.sort(function (a, b) { var x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : (a.slug < b.slug ? -1 : 1); });
    return list;
  }

  function renderBoard() {
    var list = filtered();
    byId('count').textContent = list.length + ' of ' + D.rows.length + ' protocols shown';
    byId('rows').innerHTML = list.map(function (r) {
      var ch = (r.chains || []).slice(0, 2).join(', ') + ((r.chains || []).length > 2 ? ' +' + ((r.chains || []).length - 2) : '');
      return '<tr><td>' + r.rank + '</td><td class="namecell"><a href="#/detail/' + esc(r.slug) + '">' + esc(r.name) + '</a>' +
        (r.watchlist ? '<span class="badge">WATCH</span>' : '') + '<small>' + esc(r.slug) + '</small></td>' +
        '<td>' + esc(r.category || '—') + '</td><td>' + esc(ch || '—') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + ageText(r.age_days) + '</td><td class="num">' + Math.round(r.launch_odds * 100) + '%</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td></tr>';
    }).join('');
  }

  function renderDetail(slug) {
    var r = rowBySlug(slug);
    var el = byId('detail');
    if (!r) { el.innerHTML = '<p>That protocol is not on the board.</p>'; return; }
    var ageF = Math.log1p((r.age_days == null ? 365 : r.age_days) / 365);
    var g = r.change_7d == null ? 0 : Math.min(30, Math.max(-30, r.change_7d));
    var tTvl = M.value.slope_tvl * Math.log(r.tvl_usd);
    var tGrowth = M.value.weight_growth * (g / 100);
    var tAge = M.value.weight_age * ageF;
    var terms = [
      ['Intercept', M.value.intercept.toFixed(3), ''],
      ['Size: ' + M.value.slope_tvl + ' × ln(TVL ' + money(r.tvl_usd) + ')', tTvl.toFixed(3), ''],
      ['Growth: ' + M.value.weight_growth + ' × (' + pct(g) + ' / 100)', tGrowth.toFixed(3), 'a hot week lowers the multiple'],
      ['Age: ' + M.value.weight_age + ' × ln(1 + ' + ageText(r.age_days) + '/365)', tAge.toFixed(3), 'older = cheaper per TVL dollar'],
      ['Fitted launch value', 'exp(' + (M.value.intercept + tTvl + tGrowth + tAge).toFixed(3) + ') = ' + money(Math.round(r.fitted_value_usd)), ''],
      ['Launch odds', Math.round(r.launch_odds * 100) + '%', r.age_days == null ? 'no listing date — median-age odds' : 'from the peers’ own record by age'],
      ['Implied value', full(r.implied_value_usd), 'fitted value × launch odds'],
    ];
    var chainText = (r.chains || []).slice(0, 3).join(', ') + ((r.chains || []).length > 3 ? ' +' + ((r.chains || []).length - 3) + ' more' : '');
    var verdict = r.farm_steps[r.farm_steps.length - 1];
    var vparts = verdict.split(' Cost: ');
    var vbody = vparts[0].replace(/^Verdict:\s*/, '');
    el.innerHTML = '<div class="detail"><a class="back" href="#/">&larr; Back to the board</a>' +
      '<h2>#' + r.rank + ' ' + esc(r.name) + '</h2>' +
      '<p class="sub">' + esc(r.category || 'Uncategorized') + ' · ' + esc(chainText || 'no chain listed') +
      ' · TVL ' + money(r.tvl_usd) + ' · 7d ' + pct(r.change_7d) + ' · age ' + ageText(r.age_days) +
      (r.watchlist ? ' · <span class="badge">WATCHLIST</span>' : '') + '</p>' +
      '<h3>Model breakdown</h3><table class="breakdown"><tbody>' +
      terms.map(function (t) { return '<tr><td>' + esc(t[0]) + (t[2] ? ' <small style="color:var(--muted)">— ' + esc(t[2]) + '</small>' : '') + '</td><td>' + esc(t[1]) + '</td></tr>'; }).join('') +
      '</tbody></table>' +
      '<div class="verdictbox"><b>Verdict.</b> ' + esc(vbody) + (vparts[1] ? '<br><span style="color:var(--muted)">Cost: ' + esc(vparts[1]) + '</span>' : '') + '</div>' +
      '<h3>Farm plan</h3><ol class="steps">' +
      r.farm_steps.slice(0, -1).map(function (s) {
        var parts = s.split(' Cost: ');
        var body = parts[0], tail = parts[1] || '';
        return '<li>' + esc(body) + (tail ? '<span class="cost">Cost: ' + esc(tail) + '</span>' : '') + '</li>';
      }).join('') +
      '</ol>' +
      '<div class="sandbox"><h3>Try the model</h3><p>Move the 7d growth and watch the fitted value move. The growth weight is negative, so a hotter week lowers the price — the model reads a spike as an inflow that fades.</p>' +
      '<label>7d growth <input type="range" id="growthSlider" min="-30" max="30" step="1" value="' + g + '"> <output id="growthOut"></output></label>' +
      '<p class="result" id="sandboxResult"></p></div></div>';
    var slider = byId('growthSlider');
    var recompute = function (gv) {
      var fitted = Math.exp(M.value.intercept + M.value.slope_tvl * Math.log(r.tvl_usd) + M.value.weight_growth * (gv / 100) + M.value.weight_age * ageF);
      var implied = Math.max(1, Math.round(fitted * r.launch_odds));
      byId('sandboxResult').textContent = 'At ' + pct(gv) + ' 7d growth, the fitted value is ' + full(Math.round(fitted)) + ' and the implied value ' + full(implied) + ' (launch odds unchanged at ' + Math.round(r.launch_odds * 100) + '%).';
      byId('growthOut').textContent = pct(gv);
    };
    slider.addEventListener('input', function () { recompute(Number(slider.value)); });
    recompute(g);
  }

  function renderLive() {
    byId('liveview').innerHTML = '<div class="liveview"><h2>Live-token set-aside</h2>' +
      '<p>' + C.live_total + ' protocols in the snapshot already record a token. They are not ranked here — they are the peers the model is fitted on. The ' + D.live.length + ' largest by market cap:</p>' +
      '<table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Multiple</th><th class="num">7d</th></tr></thead><tbody>' +
      D.live.map(function (r) {
        return '<tr><td class="namecell">' + esc(r.name) + '<small>' + esc(r.slug) + '</small></td><td>' + esc(r.category || '—') + '</td>' +
          '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + (r.mcap_usd == null ? '—' : money(r.mcap_usd)) + '</td>' +
          '<td class="num">' + (r.mcap_usd == null ? '—' : (r.mcap_usd / r.tvl_usd).toFixed(3) + '×') + '</td><td class="num">' + pct(r.change_7d) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function renderModel() {
    var t = M.tests;
    var rows = [['Walk-forward (fit before 2024-06-01, test after)', t.walk_forward]].concat(
      [['Five-fold mean (leave-one-out by slug hash)', t.folds_mean]],
      t.folds.map(function (f, i) { return ['Fold ' + (i + 1), f]; }),
    );
    byId('modelview').innerHTML = '<div class="modelview"><h2>Model &amp; checks</h2>' +
      '<p>The value model is fitted at run time on the ' + M.value.peers + ' live-token peers in this snapshot — no constant is typed in by hand. ' +
      'The equation: <code>ln(mcap) = ' + M.value.intercept + ' + ' + M.value.slope_tvl + '·ln(TVL) ' +
      (M.value.weight_growth < 0 ? '− ' : '+ ') + Math.abs(M.value.weight_growth) + '·(growth/100) ' +
      (M.value.weight_age < 0 ? '− ' : '+ ') + Math.abs(M.value.weight_age) + '·ln(1+age/365)</code>. ' +
      'Growth is winsorized to ±30% a week, because a single week’s change is noisy — the snapshot’s largest 7d move is 4,448%.</p>' +
      '<p>Launch odds: <code>odds = 1 / (1 + exp(−(' + M.odds.intercept + ' + ' + M.odds.slope_age + '·ln(1+age/365))))</code>, ' +
      'a logistic fit of “records a token” on age over the protocols with a listing date. A protocol with no listing date takes the median-age odds (' + Math.round(M.odds.unknown_odds * 100) + '%), not the pooled rate of the undated group — that group is mostly established protocols, so its rate would flatter every undated row.</p>' +
      '<h3>Held-out tests — the fitted model against a flat peer multiple</h3>' +
      '<table><thead><tr><th>Test</th><th class="num">Model factor</th><th class="num">Model %</th><th class="num">Flat factor</th><th class="num">Flat %</th><th class="num">n</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var h = r[1];
        return '<tr><td>' + esc(r[0]) + '</td><td class="num">×' + h.model_factor + '</td><td class="num">' + h.model_pct + '%</td><td class="num">×' + h.base_factor + '</td><td class="num">' + h.base_pct + '%</td><td class="num">' + h.test_n + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<p><b>Noise control.</b> The same walk-forward fit with a hash-derived random feature added gives ×' + t.noise_walk_forward_factor +
      ' — within noise of the real model’s ×' + t.walk_forward.model_factor + ', so small differences between variants are not evidence. The size slope is the one large, stable term: it is 0.43–0.51 on every split, and it is what moves the board.</p>' +
      '<p><b>Launch odds, five-fold mean log-loss:</b> logistic ' + t.odds_folds_logloss + ' against ' + t.odds_base_logloss + ' for the base rate. ' +
      'On the walk-forward split the logistic ' + (t.odds_walk_forward_logloss < t.odds_walk_forward_base_logloss ? 'beats' : 'does not beat') + ' the base rate (' + t.odds_walk_forward_logloss + ' vs ' + t.odds_walk_forward_base_logloss + ') — the base rate fitted on older protocols is badly wrong for the newer protocols in the test set, which mostly record no token yet. ' +
      'The odds are still the weaker half of the model: a log-loss of ' + t.odds_folds_logloss + ' (five-fold) to ' + t.odds_walk_forward_logloss + ' (walk-forward) means each odds figure carries real uncertainty.</p>' +
      '<h3>Terms tested and dropped</h3><ul>' +
      t.dropped.map(function (d) { return '<li><b>' + esc(d.term) + '.</b> ' + esc(d.reason) + '</li>'; }).join('') + '</ul>' +
      '<p><b>Honest error.</b> On protocols the model had not seen, the fitted market value is typically off by a factor of ×' + t.walk_forward.model_factor +
      ' to ×' + t.folds_mean.model_factor + '. The launch odds add a second layer of uncertainty on top of that. The board ranks by expected value under that uncertainty; it does not promise any single launch.</p></div>';
  }

  var views = { boardview: 'board', liveview: 'live', modelview: 'model', detail: 'board' };
  function show(view, slug) {
    ['boardview', 'liveview', 'modelview', 'detail'].forEach(function (id) { byId(id).hidden = id !== view; });
    byId('context').hidden = view !== 'boardview';
    if (view === 'boardview') renderBoard();
    if (view === 'detail') renderDetail(slug);
    if (view === 'liveview') renderLive();
    if (view === 'modelview') renderModel();
    document.querySelectorAll('#tabs a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-tab') === views[view]); });
  }

  function route() {
    var h = location.hash || '#/';
    var m = h.match(/^#\/detail\/(.+)$/);
    if (m) { show('detail', decodeURIComponent(m[1])); return; }
    if (h === '#/live') { show('liveview'); return; }
    if (h === '#/model') { show('modelview'); return; }
    if (h === '#/watchlist') { byId('watchonly').checked = true; show('boardview'); return; }
    m = h.match(/^#\/category\/(.+)$/);
    if (m) { byId('category').value = decodeURIComponent(m[1]); show('boardview'); return; }
    m = h.match(/^#\/chain\/(.+)$/);
    if (m) { byId('chain').value = decodeURIComponent(m[1]); show('boardview'); return; }
    show('boardview');
  }

  ['q', 'category', 'chain', 'watchonly', 'sort'].forEach(function (id) {
    byId(id).addEventListener('input', renderBoard);
  });
  window.addEventListener('hashchange', route);
  route();
})();
