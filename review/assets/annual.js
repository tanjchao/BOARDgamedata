(() => {
  const monthSelect = document.querySelector('#month-select');
  if (!monthSelect) return;

  const buttons = [...document.querySelectorAll('button[data-month]')];
  const ranking = document.querySelector('#ranking');
  const rankHeading = document.querySelector('#rank-heading');
  const rankNote = document.querySelector('#rank-note');
  const annualRanking = [...ranking.children];
  const annualNote = rankNote.textContent;
  const insight = document.querySelector('#month-insight');
  const annualInsight = insight.textContent;
  const gameList = document.querySelector('#games');
  const gameRows = [...gameList.children].map(node => ({
    node,
    name: node.querySelector('span').textContent,
    count: node.querySelector('b'),
    months: node.dataset.months.split(',').map(Number)
  }));
  const query = document.querySelector('#game-query');
  const gameStatus = document.querySelector('#games-status');
  const normalize = value => value.normalize('NFKC').toLocaleLowerCase('zh-TW').trim();
  let activeMonth = 0;
  const monthLabel = () => activeMonth === 0 ? '全年' : activeMonth === 13 ? '月份未載' : activeMonth + ' 月';

  function results(search = '') {
    return gameRows.map(row => ({
      ...row,
      value: activeMonth ? row.months[activeMonth - 1] : row.months.reduce((sum, count) => sum + count, 0)
    })).filter(row => row.value && normalize(row.name).includes(search)).sort((a, b) => b.value - a.value);
  }

  function updateCatalog() {
    const matches = results(normalize(query.value));
    for (const row of gameRows) row.node.hidden = true;
    for (const { node, count, value } of matches) {
      count.textContent = value;
      node.hidden = false;
      gameList.append(node);
    }
    gameStatus.textContent = matches.length
      ? monthLabel() + '，顯示 ' + matches.length + ' 個原始名稱。'
      : '這個範圍找不到符合的遊戲名稱。';
  }

  function renderRanking(rows) {
    if (!rows.length) {
      ranking.replaceChildren();
      rankNote.textContent = '這個月份在檔內沒有紀錄。';
      return;
    }
    const multi = rows.filter(row => row.value >= 2);
    const topCount = multi.length ? multi[Math.min(multi.length, 10) - 1].value : 1;
    const top = multi.length ? multi.filter(row => row.value >= topCount) : rows.slice(0, 10);
    rankNote.textContent = multi.length
      ? '列出至少兩筆的前十名，含並列。其餘可在完整清單查找。'
      : '每款皆為一筆。圖表顯示最多十款，全部可在完整清單查找。';
    let previous;
    let rank;
    ranking.replaceChildren(...top.map((row, index) => {
      if (previous !== row.value) rank = index + 1;
      previous = row.value;
      const item = document.createElement('li');
      item.className = 'rank-row';
      const position = document.createElement('span');
      position.className = 'rank-pos';
      position.textContent = rank;
      const title = document.createElement('span');
      title.textContent = row.name;
      const track = document.createElement('div');
      track.className = 'track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('i');
      fill.style.setProperty('--width', (100 * row.value / top[0].value) + '%');
      track.append(fill);
      const count = document.createElement('b');
      count.className = 'number';
      count.textContent = row.value;
      item.append(position, title, track, count);
      return item;
    }));
  }

  function chooseMonth(month) {
    activeMonth = month;
    monthSelect.value = month;
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(Number(button.value) === month));
    }
    rankHeading.textContent = monthLabel() + '熱門遊戲';
    if (month) {
      const rows = results();
      renderRanking(rows);
      const total = rows.reduce((sum, row) => sum + row.value, 0);
      insight.textContent = monthLabel() + '有 ' + total + ' 筆紀錄，含 ' + rows.length + ' 個原始名稱。';
    } else {
      ranking.replaceChildren(...annualRanking);
      rankNote.textContent = annualNote;
      insight.textContent = annualInsight;
    }
    updateCatalog();
  }

  for (const button of buttons) {
    button.disabled = false;
    button.addEventListener('click', () => {
      const month = Number(button.value);
      chooseMonth(activeMonth === month ? 0 : month);
    });
  }
  monthSelect.addEventListener('change', () => chooseMonth(Number(monthSelect.value)));
  query.addEventListener('input', updateCatalog);
  for (const control of document.querySelectorAll('[data-js]')) control.hidden = false;
})();
