(() => {
  const nameInput = document.querySelector('#player-name');
  const nameCount = document.querySelector('#name-count');
  const joinModal = document.querySelector('#join-modal');
  const roomModal = document.querySelector('#room-modal');
  const codeInput = document.querySelector('#room-code');
  const error = document.querySelector('#join-error');
  const exercises = [
    { name: 'JUMP', file: 'assets/img/jump.webp', alt: 'JUMP' },
    { name: 'SQUAT', file: 'assets/img/squad.webp', alt: 'SQUAT' },
    { name: 'PUSH-UP', file: 'assets/img/push-up.webp', alt: 'PUSH-UP' },
    { name: 'SIT-UP', file: 'assets/img/sit-up.webp', alt: 'SIT-UP' },
    { name: 'LUNGE', file: 'assets/img/lunge.webp', alt: 'LUNGE' },
    { name: 'PLANK', file: 'assets/img/plank.webp', alt: 'PLANK' }
  ];
  let room = null;
  let playerId = sessionStorage.getItem('rollcall-player-id');
  if (!playerId) {
    playerId = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
    sessionStorage.setItem('rollcall-player-id', playerId);
  }
  let channel = null;

  nameInput.addEventListener('input', () => { nameCount.textContent = `${nameInput.value.length} / 20`; });
  function getName() { return nameInput.value.trim().slice(0, 20); }
  function makeCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
  }
  function readRoom(code) {
    try { return JSON.parse(localStorage.getItem(`rollcall-room-${code}`)); } catch { return null; }
  }
  function saveRoom() {
    if (!room) return;
    localStorage.setItem(`rollcall-room-${room.code}`, JSON.stringify(room));
    if (channel) channel.postMessage({ type: 'room', room });
    renderRoom();
  }
  function showRoom(nextRoom) {
    room = nextRoom;
    if (channel) channel.close();
    channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(`rollcall-${room.code}`) : null;
    if (channel) channel.onmessage = ({ data }) => {
      if (data?.type === 'room' && data.room?.code === room?.code) { room = data.room; renderRoom(); }
    };
    renderRoom();
    roomModal.showModal();
  }
  function renderRoom() {
    if (!room) return;
    document.querySelector('#room-code-display').textContent = room.code;
    document.querySelector('#player-list').replaceChildren(...room.players.map(player => {
      const badge = document.createElement('span');
      badge.className = 'player-badge';
      badge.title = player.name;
      badge.textContent = player.name + (player.id === playerId ? ' (you)' : '');
      return badge;
    }));
    const current = room.players[room.turn % Math.max(room.players.length, 1)];
    const isTurn = current?.id === playerId;
    document.querySelector('#turn-text').textContent = isTurn ? 'YOUR TURN' : `${current?.name || 'PLAYER'}’S TURN`;
    document.querySelector('#roll-btn').disabled = !isTurn;
    document.querySelector('#roll-btn').classList.toggle('is-disabled', !isTurn);
    if (room.lastRoll) {
      const move = exercises.find(item => item.name === room.lastRoll.exercise);
      document.querySelector('#number-image').src = `assets/img/${room.lastRoll.number}.webp`;
      document.querySelector('#number-image').alt = `${room.lastRoll.number} TIMES`;
      document.querySelector('#exercise-image').src = move?.file || exercises[0].file;
      document.querySelector('#exercise-image').alt = move?.alt || exercises[0].alt;
      document.querySelector('#move-die').setAttribute('aria-label', room.lastRoll.exercise);
      document.querySelector('#roll-result').innerHTML = `<strong>${room.lastRoll.number} TIMES · ${room.lastRoll.exercise}</strong> — ${room.lastRoll.name}`;
    }
  }
  function addPlayer(nextRoom, name) {
    if (!nextRoom.players.some(player => player.id === playerId)) nextRoom.players.push({ id: playerId, name });
    return nextRoom;
  }
  document.querySelector('#create-btn').addEventListener('click', () => {
    const name = getName();
    if (!name) { nameInput.focus(); nameInput.setCustomValidity('Please enter a name or nickname.'); nameInput.reportValidity(); nameInput.addEventListener('input', () => nameInput.setCustomValidity(''), { once: true }); return; }
    let code;
    do { code = makeCode(); } while (readRoom(code));
    const created = { code, players: [{ id: playerId, name }], turn: 0, lastRoll: null, createdAt: Date.now() };
    localStorage.setItem(`rollcall-room-${code}`, JSON.stringify(created));
    showRoom(created);
  });
  document.querySelector('#join-btn').addEventListener('click', () => {
    error.textContent = '';
    if (getName()) sessionStorage.setItem('rollcall-name', getName());
    joinModal.showModal();
    codeInput.focus();
  });
  joinModal.addEventListener('close', () => { error.textContent = ''; });
  codeInput.addEventListener('input', () => { codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); error.textContent = ''; });
  document.querySelector('#join-form').addEventListener('submit', event => {
    event.preventDefault();
    const code = codeInput.value.trim().toUpperCase();
    const nextRoom = readRoom(code);
    if (!getName() && !sessionStorage.getItem('rollcall-name')) { error.textContent = 'Enter your name on the home screen first.'; nameInput.focus(); return; }
    if (!nextRoom) { error.textContent = 'Room not found. Check the code and try again.'; codeInput.focus(); return; }
    addPlayer(nextRoom, getName() || sessionStorage.getItem('rollcall-name'));
    localStorage.setItem(`rollcall-room-${code}`, JSON.stringify(nextRoom));
    joinModal.close();
    codeInput.value = '';
    showRoom(nextRoom);
  });
  document.querySelector('#roll-btn').addEventListener('click', () => {
    if (!room) return;
    const current = room.players[room.turn % room.players.length];
    if (current?.id !== playerId) return;
    const number = (Math.floor(Math.random() * 6) + 1) * 10;
    const exercise = exercises[Math.floor(Math.random() * exercises.length)];
    const rollButton = document.querySelector('#roll-btn');
    const diceArea = document.querySelector('.dice-area');
    diceArea.classList.add('rolling');
    rollButton.disabled = true;
    setTimeout(() => {
      diceArea.classList.remove('rolling');
      room.lastRoll = { playerId, name: current.name, number, exercise: exercise.name, time: Date.now() };
      room.turn = (room.turn + 1) % room.players.length;
      saveRoom();
    }, 760);
  });
  document.querySelector('#copy-code').addEventListener('click', async event => {
    try {
      await navigator.clipboard.writeText(room.code);
      event.currentTarget.textContent = 'COPIED ✓';
      setTimeout(() => { event.currentTarget.textContent = 'COPY ↗'; }, 1500);
    } catch {
      const selection = document.createRange();
      selection.selectNodeContents(document.querySelector('#room-code-display'));
      const selected = window.getSelection();
      selected.removeAllRanges(); selected.addRange(selection);
    }
  });
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
  [joinModal, roomModal].forEach(modal => modal.addEventListener('click', event => { if (event.target === modal) modal.close(); }));
  window.addEventListener('storage', event => {
    if (room && event.key === `rollcall-room-${room.code}` && event.newValue) {
      try { room = JSON.parse(event.newValue); renderRoom(); } catch { /* Ignore incomplete external writes. */ }
    }
  });
})();
