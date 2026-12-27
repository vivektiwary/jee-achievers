(() => {
  const box = document.querySelector('[data-readiness]');
  if (!box) return;
  fetch('/api/tests', {cache: 'no-store'})
    .then(res => res.ok ? res.json() : [])
    .then(tests => {
      if (Array.isArray(tests) && tests.some(t => t.slug === 'maths-readiness-v1-1' && Number(t.duration_minutes) === 75)) {
        box.hidden = false;
      }
    })
    .catch(() => { /* Keep the demo request available if tests cannot load. */ });
})();
