let currentDraft = null;
let currentVerification = null;

async function loadEntries() {
  const q = document.getElementById('searchInput').value;
  const cat = document.getElementById('categoryFilter').value;
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (cat && cat !== 'All') params.set('category', cat);

  const res = await fetch(`/api/entries?${params.toString()}`);
  const data = await res.json();
  const grid = document.getElementById('entriesGrid');
  grid.innerHTML = '';

  (data.entries || []).forEach((entry) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div class="meta">${entry.category} · ${entry.region}</div>
      <h3>${entry.title}</h3>
      <p style="font-family:'Source Serif 4', serif; font-size:14px;">${entry.summary}</p>
      <div class="meta">From: ${entry.learnedFrom} · Source: ${entry.source}</div>
      ${entry.safetyStatus === 'caution_flagged' ? `<div class="caution">${entry.safetyNotes}</div>` : ''}
    `;
    grid.appendChild(card);
  });
}

document.getElementById('searchInput').addEventListener('input', loadEntries);
document.getElementById('categoryFilter').addEventListener('change', loadEntries);

document.getElementById('askBtn').addEventListener('click', async () => {
  const question = document.getElementById('askInput').value.trim();
  if (!question) return;
  const out = document.getElementById('askOutput');
  out.classList.remove('hidden');
  out.textContent = 'Searching saved entries...';
  const res = await fetch('/api/archive/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  });
  const data = await res.json();
  out.innerHTML = `<p>${data.answer}</p><div class="meta">Cited: ${(data.citedTitles || []).join(', ') || 'None'}</div>`;
});

async function runCollector(isFollowUp = false) {
  const rawText = document.getElementById('rawText').value.trim();
  const sourceCredit = document.getElementById('sourceCredit').value.trim();
  const followUpAnswer = document.getElementById('followUpAnswer').value.trim();
  if (!rawText) return;

  const res = await fetch('/api/collector', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      rawText,
      sourceCredit: sourceCredit || null,
      followUpAnswer: isFollowUp ? followUpAnswer : null,
      previousDraft: isFollowUp ? currentDraft : null,
    }),
  });
  const data = await res.json();
  currentDraft = data.draft;
  currentVerification = null;
  document.getElementById('checkerBox').classList.add('hidden');

  const followBox = document.getElementById('followUpBox');
  if (currentDraft.followUpQuestion) {
    document.getElementById('followUpPrompt').textContent = currentDraft.followUpQuestion;
    followBox.classList.remove('hidden');
  } else {
    followBox.classList.add('hidden');
  }

  document.getElementById('draftTitle').textContent = currentDraft.title;
  document.getElementById('draftMeta').textContent = `${currentDraft.category} · ${currentDraft.region} · Learned from: ${currentDraft.learnedFrom}`;
  document.getElementById('draftSummary').textContent = currentDraft.summary;
  const steps = document.getElementById('draftSteps');
  steps.innerHTML = '';
  (currentDraft.materialsOrSteps || []).forEach((s) => {
    const li = document.createElement('li');
    li.textContent = s;
    steps.appendChild(li);
  });
  document.getElementById('draftBox').classList.remove('hidden');
}

document.getElementById('collectBtn').addEventListener('click', () => runCollector(false));
document.getElementById('followUpBtn').addEventListener('click', () => runCollector(true));

document.getElementById('checkBtn').addEventListener('click', async () => {
  if (!currentDraft) return;
  const res = await fetch('/api/checker', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ entry: currentDraft }),
  });
  const data = await res.json();
  currentVerification = data.verification;
  document.getElementById('checkerResults').innerHTML = `
    <p><strong>Safety (${currentVerification.safetyStatus}):</strong> ${currentVerification.safetyNotes}</p>
    <p><strong>Pakistan Practice (${currentVerification.pakistanPracticeStatus}):</strong> ${currentVerification.pakistanPracticeNotes}</p>
  `;
  document.getElementById('checkerBox').classList.remove('hidden');
});

document.getElementById('saveBtn').addEventListener('click', async () => {
  if (!currentDraft || !currentVerification) return;
  const payload = {
    ...currentDraft,
    ...currentVerification,
    rawText: document.getElementById('rawText').value.trim(),
  };
  await fetch('/api/entries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  await loadEntries();
  const statusEl = document.createElement('p');
  statusEl.textContent = 'Saved to Virsa Firestore archive.';
  statusEl.style.color = '#14532D';
  statusEl.style.fontWeight = '600';
  document.getElementById('checkerBox').appendChild(statusEl);
});

loadEntries();
