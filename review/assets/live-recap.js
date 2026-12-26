(() => {
  const dataUrl = new URL('../../gameData.js', document.currentScript.src);
  const sourceUrl = 'https://github.com/tanjchao/BOARDgamedata/blob/main/gameData.js';
  const firstYear = 2015;
  const originalYear = 2026;
  const status = document.querySelector('#live-recap-status');
  const number = new Intl.NumberFormat('zh-TW');
  const byName = new Intl.Collator('zh-Hant-TW');
  const all = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const one = (selector, parent = document) => parent.querySelector(selector);
  const set = (selector, value, parent = document) => { one(selector, parent).textContent = value; };
  const monthCounts = () => Array(13).fill(0);
  const pad = value => String(value).padStart(2, '0');

  function readRecords(source) {
    const match = /^(?:\uFEFF)?\s*(?:(?:const|let|var)\s*)?gameData\s*=\s*(\[[\s\S]*\])\s*;?\s*$/.exec(source);
    if (!match) throw new Error('找不到 gameData 陣列');
    const withoutTrailingCommas = match[1].replace(/"(?:[^"\\]|\\[\s\S])*"|,(?=\s*[}\]])/g,
      token => token === ',' ? ' ' : token);
    const rows = JSON.parse(withoutTrailingCommas);
    let line = 1 + (source.slice(0, source.indexOf('[')).match(/\n/g) || []).length;
    let depth = 0;
    const lines = [];
    for (const token of match[1].matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\]\n]/g)) {
      if (token[0] === '\n') line++;
      if (token[0] === '{' && depth === 1) lines.push(line);
      if (token[0] === '{' || token[0] === '[') depth++;
      if (token[0] === '}' || token[0] === ']') depth--;
    }
    if (!rows.length || rows.length !== lines.length) throw new Error('找不到完整紀錄');
    return rows.map((row, index) => {
      const rawDate = String(row.date).trim();
      const date = /^(\d{4})(?:\/(\d{1,2})(?:\/(\d{1,2}))?)?/.exec(
        /^\d{4}-\d{1,2}-\d{1,2}$/.test(rawDate) ? rawDate.replaceAll('-', '/') : rawDate);
      if (!date || typeof row.name !== 'string' || !row.name.trim()) throw new Error('有紀錄缺少年份或名稱');
      const y = Number(date[1]);
      const month = /盒蓋未記錄/.test(row.date) ? 0 : Number(date[2] || 0);
      const day = month ? Number(date[3] || 0) : 0;
      const daysInMonth = new Date(Date.UTC(y, month, 0)).getUTCDate();
      const exact = month > 0 && month <= 12 && day > 0 && day <= daysInMonth && (!rawDate.includes('-') || /^\d{4}-\d{1,2}-\d{1,2}$/.test(rawDate));
      if (month > 12) throw new Error('有紀錄的月份不正確');
      return { ...row, year: y, month, day, exact, line: lines[index] };
    });
  }

  function summarize(records) {
    const firstYears = new Map();
    const groups = new Map();
    const yearRows = records.slice().sort((a, b) =>
      a.year - b.year || (a.month || 13) - (b.month || 13) || (a.day || 32) - (b.day || 32) || a.line - b.line);
    for (const row of yearRows) {
      if (!firstYears.has(row.name)) firstYears.set(row.name, row.year);
      if (!groups.has(row.year)) groups.set(row.year, []);
      groups.get(row.year).push(row);
    }
    const years = new Map();
    const yearsToShow = new Set(Array.from({length: originalYear - firstYear + 1}, (_, i) => firstYear + i));
    for (const y of groups.keys()) if (y > originalYear) yearsToShow.add(y);
    for (const y of [...yearsToShow].sort((a,b) => a-b)) {
      const d = { rows: groups.get(y) || [], months: monthCounts(), games: new Map(), days: new Map(),
        people: new Map(), knownPeople: new Map(), emptyPeople: 0, groupedPeople: 0,
        firsts: [], firstMonths: monthCounts(), pairs: new Map(), noNotes: 0, last: null };
      for (const row of d.rows) {
        d.months[row.month]++;
        let game = d.games.get(row.name);
        if (!game) {
          game = { name: row.name, total: 0, months: monthCounts() };
          d.games.set(row.name, game);
          if (firstYears.get(row.name) === y) {
            d.firsts.push(row);
            d.firstMonths[row.month]++;
          }
        }
        game.total++;
        game.months[row.month]++;
        const size = Array.isArray(row.players) ? row.players.length : 0;
        d.people.set(size, (d.people.get(size) || 0) + 1);
        const named = Array.isArray(row.players) ? row.players.map(value => String(value ?? '').trim()).filter(Boolean) : [];
        if (!named.length) d.emptyPeople++;
        else if (/\d+人|同學|夥伴|家人|全家|一群|學生|[+、／/]/.test(named.join(' '))) d.groupedPeople++;
        else d.knownPeople.set(named.length, (d.knownPeople.get(named.length) || 0) + 1);
        if (!String(row.content ?? '').trim()) d.noNotes++;
        if (row.exact) {
          const dateKey = pad(row.month) + '/' + pad(row.day);
          d.days.set(dateKey, row);
          d.last = row;
          const key = JSON.stringify([dateKey, row.name]);
          if (!d.pairs.has(key)) d.pairs.set(key, []);
          d.pairs.get(key).push(row);
        }
      }
      years.set(y, d);
    }
    return years;
  }

  function label(row) {
    return row ? pad(row.month) + '/' + pad(row.day) : '日期待補';
  }

  function reviewUrl(y) {
    return y === originalYear ? '../' : y < originalYear ? y + '/' : 'year/?year=' + y;
  }

  function updateArchive(years) {
    const entries = [...years];
    const [latestYear, latest] = entries.at(-1);
    const peak = Math.max(1, ...entries.map(([, d]) => d.rows.length));
    const best = entries.reduce((a,b) => a[1].rows.length >= b[1].rows.length ? a : b);
    const metrics = all('.metric');
    const period = firstYear + '–' + latestYear;
    const dated = latest.last ? latestYear + ' 截至 ' + label(latest.last) : latestYear + ' 年';
    set('strong', number.format(entries.length), metrics[0]);
    set('strong', number.format(entries.reduce((sum, [, d]) => sum + d.rows.length, 0)), metrics[1]);
    set('span', period + ' 原始紀錄總筆數', metrics[1]);
    set('strong', number.format(latest.rows.length), metrics[2]);
    set('span', dated + '的紀錄筆數', metrics[2]);
    set('.hero-copy .kicker', period + ' 桌遊紀錄');
    set('#compare-head', '歷年遊玩紀錄比較');
    set('#comparison .section-head p:last-child', best[0] + ' 年有 ' + best[1].rows.length +
      ' 筆，目前居首。總覽依本站資料列出 ' + entries.length + ' 個年度。');
    set('#comparison figcaption', '柱高為原始紀錄筆數。點年份可進入該年回顧。' +
      (latest.last ? latestYear + ' 年統計至 ' + label(latest.last) + '。' : ''));
    set('footer span', '歷年桌遊回顧 · ' + period);
    refreshSource();

    const chart = one('.year-chart');
    const grid = one('.archive-grid');
    const cards = new Map(all('.archive-card', grid).map(card => [Number(one('h3', card).textContent.slice(0,4)), card]));
    const chartTemplate = chart.firstElementChild;
    const cardTemplate = cards.get(originalYear);
    const bars = [];
    const archiveCards = [];
    for (const [y,d] of entries) {
      const partial = (y === originalYear || y === latestYear) && label(d.last) !== '12/31';
      const showDate = y >= originalYear;
      const cutoff = d.last ? '截至 ' + label(d.last) : '日期待補';
      const bar = chartTemplate.cloneNode(true);
      bar.href = reviewUrl(y);
      bar.classList.toggle('partial', partial);
      set('.month-name', String(y).slice(-2) + (partial ? '*' : ''), bar);
      set('b', d.rows.length, bar);
      bar.setAttribute('aria-label', y + ' 年，' + d.rows.length + ' 筆' + (showDate ? '，' + cutoff : ''));
      one('.month-bar', bar).style.setProperty('--height', (82 * d.rows.length / peak) + '%');
      bars.push(bar);

      const card = cards.get(y) || cardTemplate.cloneNode(true);
      card.href = reviewUrl(y);
      set('h3', y + ' 年', card);
      if (showDate) set('.archive-status', cutoff, card);
      if (!cards.has(y)) set('p', '每月趨勢、熱門遊戲與原始試玩紀錄。', card);
      set('.archive-count', d.rows.length + ' 筆 · ' + d.games.size + ' 個原始名稱 · ' +
        d.firsts.length + ' 個首見名稱', card);
      const maxMonth = Math.max(1, ...d.months.slice(1));
      all('.sparkline i', card).forEach((mark, i) => {
        const month = i + 1;
        mark.classList.toggle('partial', partial && month === 12);
        mark.classList.toggle('peak', d.months[month] === maxMonth);
        mark.style.setProperty('--height', (100 * d.months[month] / maxMonth) + '%');
      });
      archiveCards.unshift(card);
    }
    chart.style.setProperty('--year-count', entries.length);
    chart.replaceChildren(...bars);
    grid.replaceChildren(...archiveCards);
  }

  function refreshSource() {
    const source = one('footer a');
    source.href = sourceUrl;
    source.textContent = 'GitHub 原始資料';
  }

  function element(tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function track(width) {
    const bar = element('div', '', 'track');
    bar.setAttribute('aria-hidden', 'true');
    const fill = element('i');
    fill.style.setProperty('--width', width + '%');
    bar.append(fill);
    return bar;
  }

  function sourceLink(row, text = '原始紀錄 #' + row.id) {
    const link = element('a', text, 'source');
    link.href = sourceUrl + '#L' + row.line;
    return link;
  }

  function recordDate(row) {
    if (row.month && row.day) return label(row);
    return row.month ? row.month + ' 月（無日）' : '月份未載';
  }

  function appendExamples(section, title, rows) {
    if (!rows.length) return;
    const intro = element('p', '', 'caption');
    intro.textContent = title + '，引自當年的原始紀錄。';
    const stories = element('div', '', 'stories');
    for (const row of rows) {
      const article = element('article', '', 'panel story');
      const note = String(row.content).trim().replace(/\s+/g,' ');
      const snippet = Array.from(note);
      article.append(element('p', recordDate(row), 'kicker'), element('h3', row.name),
        element('p', snippet.slice(0,140).join('') + (snippet.length > 140 ? '…' : '')), sourceLink(row));
      stories.append(article);
    }
    section.append(intro, stories);
  }

  function updateAudit(d, records, mode) {
    set('#methods .section-head p:last-child', '本年有 ' + d.days.size + ' 個可確認日期，' + d.noNotes +
      ' 筆缺少可用心得。每筆對應一個原始資料物件，僅憑這些紀錄無法可靠加總全年對局。');
    const duplicateIds = records.length - new Set(records.map(row => row.id)).size;
    const pairs = [...d.pairs.values()].filter(rows => rows.length > 1);
    const summary = (duplicateIds ? '整份資料有 ' + duplicateIds + ' 筆額外使用重複 ID 的紀錄。' : '整份資料的 ID 皆唯一。') +
      '本年同日同名有 ' + pairs.length + ' 組、共 ' + pairs.reduce((sum, rows) => sum + rows.length, 0) +
      ' 筆，可能包含同日多局或不同劇本。';
    const list = one('.same-day');
    if (list) {
      list.replaceChildren(...pairs.map(rows => {
        const item = element('li', label(rows[0]) + ' ' + rows[0].name + ' · ' + rows.length + ' 筆 ');
        for (const row of rows) item.append(sourceLink(row, '#' + row.id), ' ');
        return item;
      }));
      if (!pairs.length) list.append(element('li', '沒有可確認完整日期的同日同名紀錄。'));
      set('summary', '查看同日同名查核清單（' + pairs.length + ' 組）', list.parentElement);
    }

    const candidates = new Map();
    for (const name of d.games.keys()) {
      const key = name.normalize('NFKC').toLocaleLowerCase('zh-TW').replace(/[\p{P}\p{Z}\s]/gu, '');
      if (!candidates.has(key)) candidates.set(key, []);
      candidates.get(key).push(name);
    }
    const variants = [...candidates.values()].filter(names => names.length > 1);
    const panel = element('div', '', 'panel catalog');
    panel.append(element('h3', '依最新資料查核'), element('p', summary), element('p', variants.length
      ? '忽略字形寬度、大小寫、空白和標點後，有 ' + variants.length + ' 組名稱可能相同。榜單仍保留各筆原名。'
      : '忽略字形寬度、大小寫、空白和標點後，本年沒有找到可能相同的名稱。'));
    if (variants.length) {
      const list = element('ul');
      for (const names of variants) list.append(element('li', names.join(' ／ ')));
      panel.append(list);
    }
    if (mode === 'root') panel.append(element('p', '試玩摘要及原版查核案例保留撰寫時的來源版本。'));
    one('#methods .section-head').after(panel);
  }

  function updateYear(y, d, records, mode, latestYear) {
    const isRoot = mode === 'root';
    const isFuture = mode === 'future';
    const total = d.rows.length;
    const lastLabel = label(d.last);
    const partial = (isRoot || y === latestYear && isFuture) && lastLabel !== '12/31';
    const cutoff = d.last ? '最新完整日期為 ' + lastLabel + '。' : '目前沒有可確認到日的日期。';
    const decemberNote = partial && d.last?.month === 12 ? '12 月統計至 ' + d.last.day + ' 日。' : partial ? cutoff : '';
    const yearText = isRoot && d.last ? '全年截至 ' + lastLabel : '全年';
    if (isRoot) {
      const time = one('.hero-copy time:last-of-type');
      time.textContent = d.last ? ' ' + d.last.month + ' 月 ' + d.last.day + ' 日' : ' 最新完整日期待補';
      if (d.last) time.dateTime = y + '-' + lastLabel.replace('/', '-');
      else time.removeAttribute('datetime');
    } else {
      set('#live-year-intro', '依本站原始資料統計。' + cutoff);
    }
    if (isFuture) {
      set('h1', y + ' 桌遊回顧');
      set('#live-year-path', y + ' 年度');
      document.title = y + ' 桌遊回顧｜BOARDgamedata';
    }
    [total, d.games.size, d.days.size].forEach((value, i) => { all('.metrics strong')[i].textContent = value; });
    set('footer span', y + ' 年度桌遊回顧' + (isRoot && d.last ? ' · 資料截至 ' + lastLabel : ''));
    refreshSource();

    const select = one('#month-select');
    select.options[0].textContent = yearText;
    select.options[12].textContent = '12 月' + (partial ? d.last?.month === 12
      ? '（截至 ' + d.last.day + ' 日）' : '（尚未完整）' : '');
    const unknown = one('option[value="13"]', select);
    if (d.months[0] && !unknown) {
      const option = element('option', '月份未載');
      option.value = '13';
      select.append(option);
    } else if (unknown && !d.months[0]) unknown.remove();
    const months = d.months.slice(1);
    const peak = Math.max(...months);
    const peaks = months.flatMap((n,i) => n === peak && n > 0 ? [i+1] : []);
    set('#trend-heading', peaks.length === 1 ? peaks[0] + ' 月紀錄最多' : '每月遊玩趨勢');
    set('#trend .section-head p:last-child', peaks.length ? peaks.join('、') + ' 月各有 ' + peak +
      ' 筆，為全年最高。點月份可查看當月人氣榜。' : '目前沒有可按月份統計的紀錄。');
    for (const button of all('button.month')) {
      const month = Number(button.value);
      const n = d.months[month === 13 ? 0 : month];
      button.hidden = month === 13 && !n;
      set('b', n, button);
      button.setAttribute('aria-label', (month === 13 ? '月份未載' : month + ' 月') + '，' + n + ' 筆');
      one('.month-bar', button).style.setProperty('--height', (83 * n / Math.max(1, peak, d.months[0])) + '%');
      if (month === 12) {
        button.classList.toggle('partial', partial);
        set('.month-name', partial ? '12月*' : '12月', button);
      }
    }
    set('#trend figcaption', '依原始日期欄位歸月。' + (d.months[0] ? d.months[0] + ' 筆月份未載，可用選單查看。' : '') +
      (partial ? '斜線柱表示 12 月資料尚未涵蓋月底。' + decemberNote : ''));

    const games = [...d.games.values()].sort((a,b) => b.total - a.total || byName.compare(a.name,b.name));
    one('#games').replaceChildren(...games.map(game => {
      const item = element('li');
      item.dataset.months = [...game.months.slice(1),game.months[0]].join(',');
      item.dataset.total = game.total;
      item.append(element('span', game.name), element('b', game.total));
      return item;
    }));
    const people = [...(isRoot ? d.people : d.knownPeople)].sort((a,b) => a[0] - b[0]);
    const peopleTotal = people.reduce((sum,[,n]) => sum+n,0);
    const most = people.reduce((best, entry) => entry[1] > best[1] ? entry : best, [0,0]);
    const leader = games[0];
    set('#popularity .section-head p:last-child', leader ? '《' + leader.name + '》以 ' + leader.total + ' 筆居首。' +
      (most[1] ? (most[0] ? most[0] + ' 人名單' : '空白名單') + '最多，共 ' + most[1] + ' 筆。' : '') : '目前沒有遊玩紀錄。');
    const players = isRoot ? one('.player-row').parentElement : one('figure:has(.people-note) .data-list');
    players.replaceChildren(...people.map(([size,n]) => {
      const li = element('li', '', 'player-row' + (size === most[0] ? ' most' : ''));
      li.append(element('span', size ? size + ' 人' : '未載'),track(100*n/most[1]),
        element('b', n, 'number'),element('small',(100*n/peopleTotal).toFixed(1)+'%'));
      return li;
    }));
    if (!isRoot) set('.people-note', '另有 ' + d.emptyPeople + ' 筆名單空白、' + d.groupedPeople +
      ' 筆含群體代稱或合併文字，兩類皆未納入人數比例。');

    set('#first-plays .section-head p:last-child', '比對檔內較早年份，' + y + ' 年有 ' + d.firsts.length +
      ' 個原始名稱首次出現。包含新版、擴充和自創作品。玩家初玩可能早於檔內首見。');
    set('#first-plays summary', '每月首見筆記與 ' + d.firsts.length + ' 個遊戲名稱');
    const firstCaption = one('#first-plays details .caption');
    if (firstCaption) firstCaption.textContent = '依名稱在資料中第一次出現的月份分類。' + decemberNote;
    const firstBars = one('.first-bars');
    let unknownFirsts = one('.unknown', firstBars);
    if (d.firstMonths[0] && !unknownFirsts) {
      unknownFirsts = element('div','','unknown');
      unknownFirsts.append(element('b'),element('span','未載'));
      firstBars.append(unknownFirsts);
    } else if (unknownFirsts && !d.firstMonths[0]) unknownFirsts.remove();
    firstBars.classList.toggle('with-unknown', Boolean(d.firstMonths[0]));
    all('b', firstBars).forEach((b,i) => { b.textContent = d.firstMonths[(i+1)%13]; });
    set('div:nth-child(12) span', partial ? '12月*' : '12月', firstBars);
    one('.first-list').replaceChildren(...d.firsts.map(row => {
      const el = element('li');
      el.append(sourceLink(row,row.name),element('span',recordDate(row),'first-date'));
      return el;
    }));

    if (isRoot) {
      const design = d.games.get('詩情畫意');
      set('#design strong', (design?.total || 0) + ' 筆紀錄');
      set('#design strong + span', design ? design.months.flatMap((n,m) => n ? [(m ? m + ' 月' : '月份未載') +
        ' ' + n] : []).join(' · ') : '目前沒有這款遊戲的紀錄');
      // Existing display panels cite the archived edition rather than claiming their prose is freshly computed.
      const originalCards = all('#methods article');
      const version = originalCards.find(card => one('h3',card).textContent === '版本與截止日');
      set('p', '即時統計採本站 gameData.js。試玩摘要保留編寫當時的原始資料連結。' + cutoff, version);
      one('a',version).href = sourceUrl;
    }
    updateAudit(d, records, mode);
    if (isFuture) {
      const withNotes = rows => rows.filter(row => String(row.content ?? '').trim());
      appendExamples(one('#first-plays'),'首見遊戲的原文摘錄',withNotes(d.firsts).slice(-3).reverse());
      const notes = withNotes(d.rows).slice(-3).reverse();
      appendExamples(one('#methods'),'近期心得摘錄',notes);
      const designNotes = withNotes(d.rows).filter(row =>
        /《?(詩情畫意|說文解圖|諸神電競場)》?/.test(row.name) || /自創.{0,12}(?:試玩|測試)|(?:試玩|測試).{0,12}自創/.test(row.content));
      if (designNotes.length) {
        const section = element('section');
        section.id = 'design';
        section.append(element('h2','自創桌遊試玩'));
        appendExamples(section,'依遊戲名稱或原文標記挑出的試玩',designNotes.slice(-3).reverse());
        one('#methods').before(section);
      }
      for (const selector of ['.metrics','#trend','#popularity','#first-plays','#methods']) one(selector).hidden = false;
    }
    return {yearText, decemberNote, compactRanking: !isRoot};
  }

  function mountYear({yearText, decemberNote, compactRanking}) {
    const monthSelect = one('#month-select');
    const monthButtons = all('button.month');
    const ranking = one('#ranking');
    const gameList = one('#games');
    const query = one('#game-query');
    const rows = all('li', gameList).map(node => ({
      node,
      name: one('span', node).textContent,
      count: one('b', node),
      total: Number(node.dataset.total ?? one('b', node).textContent),
      months: node.dataset.months.split(',').map(Number)
    }));
    const normalize = text => text.normalize('NFKC').toLocaleLowerCase('zh-TW').trim();
    let activeMonth = 0;
    const monthLabel = () => activeMonth === 13 ? '月份未載' : activeMonth ? activeMonth + ' 月' : yearText;
    const countFor = row => activeMonth ? row.months[activeMonth - 1] : row.total;

    function matchingGames(search = '') {
      const term = normalize(search);
      return rows.map(row => ({ ...row, value: countFor(row) }))
        .filter(row => row.value && normalize(row.name).includes(term))
        .sort((a,b) => b.value - a.value);
    }

    function updateCatalog() {
      const matches = matchingGames(query.value);
      for (const row of rows) row.node.hidden = true;
      for (const {node, count, value} of matches) {
        count.textContent = value;
        node.hidden = false;
        gameList.append(node);
      }
      set('#games-status', matches.length
        ? monthLabel() + '，顯示 ' + matches.length + ' 個名稱。'
        : '這個範圍找不到符合的遊戲名稱。');
    }

    function chooseMonth(month) {
      activeMonth = month;
      monthSelect.value = month;
      monthButtons.forEach(button => button.setAttribute('aria-pressed', String(Number(button.value) === month)));
      set('#rank-heading', (month ? monthLabel() : '全年') + '熱門遊戲');
      const matches = matchingGames();
      const qualifying = compactRanking ? matches.filter(row => row.value >= 2) : matches;
      const top = qualifying.length
        ? qualifying.filter((row,i) => i < 10 || row.value === qualifying[9]?.value)
        : matches.slice(0,10);
      const rankNote = one('#rank-note');
      if (rankNote) rankNote.textContent = !matches.length ? '這個範圍沒有紀錄。' : qualifying.length
        ? '列出至少兩筆的前十名，含並列。其餘可在完整清單查找。'
        : '每款皆為一筆。圖表顯示最多十款，全部可在完整清單查找。';
      let lastValue;
      let lastRank;
      ranking.replaceChildren(...top.map((row, i) => {
          if (lastValue !== row.value) lastRank = i + 1;
          lastValue = row.value;
          const item = element('li', '', 'rank-row');
          item.append(element('span', lastRank, 'rank-pos'), element('span', row.name),
            track(100 * row.value / top[0].value), element('b', row.value, 'number'));
          return item;
        }));
      const total = matches.reduce((sum, row) => sum + row.value, 0);
      set('#month-insight', monthLabel() + '，共 ' + total + ' 筆紀錄、' + matches.length + ' 個名稱。' +
        (month === 12 ? decemberNote : ''));
      updateCatalog();
    }

    for (const button of monthButtons) {
      button.disabled = false;
      button.addEventListener('click', () => {
        const month = Number(button.value);
        chooseMonth(activeMonth === month ? 0 : month);
      });
    }
    monthSelect.addEventListener('change', () => chooseMonth(Number(monthSelect.value)));
    query.addEventListener('input', updateCatalog);
    all('[data-js]').forEach(control => { control.hidden = false; });
    chooseMonth(0);
  }

  async function main() {
    const mode = document.body.dataset.liveRecap;
    const isFuture = mode === 'future';
    const isArchive = mode === 'archive';
    const param = new URLSearchParams(location.search).get('year') || '';
    const selectedYear = isFuture ? Number(param) : Number(document.body.dataset.recapYear);
    const useSnapshot = !isFuture && !isArchive;
    const fallback = useSnapshot ? {
      yearText: one('#month-select').options[0].textContent,
      decemberNote: mode === 'root' ? '依隨頁版本的截止日期統計。' : '',
      compactRanking: mode !== 'root'
    } : null;
    if (isFuture && (!/^\d{4}$/.test(param) || selectedYear <= originalYear)) {
      status.textContent = '請從歷年總覽選取 2027 年或之後的年度。';
      return;
    }
    try {
      const response = await fetch(dataUrl, {cache: 'no-cache', signal: AbortSignal.timeout(12000)});
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const records = readRecords(await response.text());
      const years = summarize(records);
      if (isArchive) updateArchive(years);
      else {
        if (!years.has(selectedYear)) {
          set('h1', selectedYear + ' 桌遊回顧');
          status.textContent = '本站資料目前沒有 ' + selectedYear + ' 年的紀錄。';
          return;
        }
        const settings = updateYear(selectedYear, years.get(selectedYear), records, mode, [...years.keys()].at(-1));
        mountYear(settings);
      }
      status.textContent = '統計已從本站資料重新計算。';
    } catch (error) {
      console.warn('回顧資料更新失敗', error);
      status.textContent = isFuture ? '目前無法載入原始資料，請稍後重新開啟。' :
        '目前無法載入最新資料，顯示隨頁附帶的回顧版本。';
      if (useSnapshot) mountYear(fallback);
    }
  }
  main();
})();
