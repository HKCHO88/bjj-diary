// 연습 영상: IndexedDB 저장 + 브라우저 안에서 구간 자르기/해상도 줄이기(무음 MP4 또는 WebM)
const Videos = (() => {
  const DB_NAME = 'bjj-diary-media', STORE = 'videos', MAX_SEC = 10, LONG_SIDE = 640, BITRATE = 900_000;

  // ---------- IndexedDB ----------
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const s = r.result.createObjectStore(STORE, { keyPath: 'id' });
        s.createIndex('techId', 'techId');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => { dbp = null; rej(r.error); };
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(STORE, mode);
      const out = fn(t.objectStore(STORE));
      t.oncomplete = () => res(out && 'result' in out ? out.result : out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('저장 공간이 부족하거나 저장이 취소됐어요.'));
    });
  }
  const put = v => tx('readwrite', s => s.put(v));
  const get = id => tx('readonly', s => s.get(id));
  const remove = id => tx('readwrite', s => s.delete(id));
  const all = () => tx('readonly', s => s.getAll());
  const clear = () => tx('readwrite', s => s.clear());
  async function listByTech(techId) {
    const list = await tx('readonly', s => s.index('techId').getAll(techId));
    return list.sort((a, b) => a.createdAt - b.createdAt);
  }
  async function removeByTech(techId) {
    const list = await listByTech(techId);
    await Promise.all(list.map(v => remove(v.id)));
  }
  async function countByTech() {
    const list = await all();
    const out = {};
    list.forEach(v => { out[v.techId] = (out[v.techId] || 0) + 1; });
    return out;
  }

  // ---------- 지원 여부 ----------
  function recorderMime() {
    if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
    const cands = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    return cands.find(m => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || null;
  }

  // ---------- 영상 로드 ----------
  function loadVideo(src) {
    return new Promise((res, rej) => {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      v.onloadedmetadata = async () => { await fixDuration(v); res(v); };
      v.onerror = () => rej(new Error('이 영상 형식을 열 수 없어요.'));
      v.src = src;
    });
  }
  // MediaRecorder로 만든 WebM은 길이(duration)가 Infinity로 나와서 탐색이 안 됨 → 끝까지 한 번 이동시켜 길이를 확정
  function fixDuration(v) {
    if (Number.isFinite(v.duration)) return Promise.resolve();
    return new Promise(res => {
      const done = () => { v.removeEventListener('timeupdate', done); v.currentTime = 0; res(); };
      v.addEventListener('timeupdate', done);
      v.currentTime = 1e101;
      setTimeout(done, 1500);
    });
  }
  const seek = (v, t) => new Promise(res => {
    if (Math.abs(v.currentTime - t) < 0.01) return res();
    const on = () => { v.removeEventListener('seeked', on); res(); };
    v.addEventListener('seeked', on); v.currentTime = t;
    setTimeout(on, 2000);
  });

  // ---------- 자르기 + 축소 + 재인코딩 ----------
  // 원본을 실제 속도로 재생하면서 작은 캔버스에 그리고, 그 캔버스를 녹화한다 (소리 없음).
  async function transcode(srcVideo, start, length, { onProgress, signal } = {}) {
    const mime = recorderMime();
    if (!mime) throw new Error('이 브라우저는 영상 변환을 지원하지 않아요.');
    length = Math.min(MAX_SEC, Math.max(0.5, length));
    const end = Math.min(srcVideo.duration, start + length);
    const vw = srcVideo.videoWidth, vh = srcVideo.videoHeight;
    const scale = Math.min(1, LONG_SIDE / Math.max(vw, vh));
    const w = Math.round(vw * scale / 2) * 2, h = Math.round(vh * scale / 2) * 2;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d');
    const draw = () => g.drawImage(srcVideo, 0, 0, w, h);

    srcVideo.pause();
    await seek(srcVideo, start);
    draw();
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: BITRATE });
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise(res => { rec.onstop = res; });

    let raf = 0, finished = false, aborted = false;
    const finish = () => {
      if (finished) return; finished = true;
      cancelAnimationFrame(raf); srcVideo.pause();
      if (rec.state !== 'inactive') rec.stop();
      stream.getTracks().forEach(t => t.stop());
    };
    if (signal) signal.addEventListener('abort', () => { aborted = true; finish(); });
    const loop = () => {
      if (finished) return;
      draw();
      onProgress && onProgress(Math.min(1, (srcVideo.currentTime - start) / (end - start)));
      if (srcVideo.currentTime >= end - 0.03 || srcVideo.ended) return finish();
      raf = requestAnimationFrame(loop);
    };
    // 원본이 실제로 재생되기 시작한 뒤에 녹화를 시작해야 앞부분에 멈춘 화면이 녹화되지 않는다
    srcVideo.playbackRate = 1;
    await srcVideo.play();
    await new Promise(res => {
      const t0 = srcVideo.currentTime, until = performance.now() + 3000;
      const chk = () => (srcVideo.currentTime > t0 + 0.01 || performance.now() > until) ? res() : requestAnimationFrame(chk);
      chk();
    });
    rec.start(250);
    // 중간에 버퍼링으로 멈추면 녹화도 잠깐 멈춤
    const onWait = () => { if (rec.state === 'recording') rec.pause(); };
    const onPlay = () => { if (rec.state === 'paused') rec.resume(); };
    srcVideo.addEventListener('waiting', onWait); srcVideo.addEventListener('playing', onPlay);
    loop();
    // 화면이 잠기거나 탭이 백그라운드로 가면 requestAnimationFrame이 멈추므로 시간 기준으로도 종료
    const guard = setTimeout(finish, (end - start) * 1000 + 4000);
    await stopped;
    clearTimeout(guard);
    srcVideo.removeEventListener('waiting', onWait); srcVideo.removeEventListener('playing', onPlay);
    if (aborted) throw new Error('취소했어요.');
    const type = mime.split(';')[0];
    const blob = new Blob(chunks, { type });
    if (!blob.size) throw new Error('변환된 영상이 비어 있어요. 변환 중에는 화면을 켜 둔 채로 기다려 주세요.');
    // 실제 결과 파일 길이를 재서 저장 (반복 구간 계산에 사용)
    let duration = end - start;
    try {
      const u = URL.createObjectURL(blob), chk = await loadVideo(u);
      if (Number.isFinite(chk.duration) && chk.duration > 0) duration = chk.duration;
      chk.removeAttribute('src'); URL.revokeObjectURL(u);
    } catch (e) { /* 길이 측정 실패 시 요청한 길이 사용 */ }
    // 기기가 느려 원본이 실시간보다 느리게 재생되면 결과가 슬로모션으로 녹화됨 → 재생 배율(rate)로 보정
    const want = end - start;
    const rate = duration > want * 1.05 ? +(duration / want).toFixed(3) : 1;
    return { blob, mime: type, width: w, height: h, duration: +duration.toFixed(2), rate };
  }

  // 변환을 못 하는 기기용: 원본을 그대로 두고 재생 구간만 기억
  function rawClip(file, start, length, v) {
    return { blob: file, mime: file.type || 'video/mp4', width: v.videoWidth, height: v.videoHeight,
      duration: +Math.min(MAX_SEC, length).toFixed(2), clipStart: start };
  }

  async function addClip(techId, data, title) {
    const v = Object.assign({ id: Store.uid(), techId, title: title || '', createdAt: Date.now(), clipStart: 0 }, data);
    await put(v);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return v;
  }

  // ---------- 백업용 변환 ----------
  const blobToBase64 = b => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
  function base64ToBlob(b64, type) {
    const bin = atob(b64), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type });
  }
  async function exportAll() {
    const list = await all();
    return Promise.all(list.map(async v => {
      const { blob, ...meta } = v;
      return { ...meta, data: await blobToBase64(blob) };
    }));
  }
  async function importAll(list) {
    await clear();
    for (const v of list) {
      const { data, ...meta } = v;
      await put({ ...meta, blob: base64ToBlob(data, meta.mime) });
    }
  }

  // ---------- 기기 점검 ----------
  async function diagnose() {
    const out = [];
    const mime = recorderMime();
    out.push(['영상 변환(녹화)', mime ? `가능 · ${mime.split(';')[0].replace('video/', '').toUpperCase()}` : '불가 → 원본 구간 저장으로 대체', !!mime]);
    let idb = false;
    try { await db(); idb = true; } catch (e) { /* 실패 */ }
    out.push(['영상 저장소(IndexedDB)', idb ? '사용 가능' : '사용 불가', idb]);
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    out.push(['홈 화면 앱으로 실행', standalone ? '예' : '아니요 (브라우저 탭)', standalone]);
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      const mb = x => (x / 1048576).toFixed(1) + 'MB';
      out.push(['저장 공간', `${mb(e.usage || 0)} 사용 / 약 ${mb(e.quota || 0)} 가능`, true]);
    }
    if (navigator.storage && navigator.storage.persisted) {
      const p = await navigator.storage.persisted();
      out.push(['영구 저장', p ? '허용됨 (자동 삭제 안 됨)' : '미허용 (오래 안 쓰면 지워질 수 있음)', p]);
    }
    if (idb) {
      const list = await all();
      const size = list.reduce((a, v) => a + (v.blob ? v.blob.size : 0), 0);
      out.push(['저장된 영상', `${list.length}개 · ${(size / 1048576).toFixed(1)}MB`, true]);
    }
    return out;
  }

  return { MAX_SEC, put, get, remove, all, clear, listByTech, removeByTech, countByTech,
    recorderMime, loadVideo, fixDuration, transcode, rawClip, addClip, exportAll, importAll, diagnose };
})();
