/* Submit feedback: category, location, description, contact details (FR06),
   optional photo (FR07), required-field checks (FR08), reference number (FR09) */
MC.page(async () => {
  const form = MC.$('#feedback-form');
  const btn = MC.$('#submit-btn');
  const category = MC.$('#category');
  const desc = MC.$('#description');
  const count = MC.$('#description-count');
  const photo = MC.$('#photo');
  const preview = MC.$('#photo-preview');
  const previewImg = MC.$('#photo-preview-img');

  category.insertAdjacentHTML('beforeend',
    MC.CATEGORIES.map((c) => `<option value="${c.value}">${MC.esc(c.label)}</option>`).join(''));

  // Links from other pages can pre-fill the form,
  // e.g. feedback.html?category=NoiseAndDust&location=Gelugor
  const pCategory = MC.param('category');
  if (MC.CATEGORIES.some((c) => c.value === pCategory)) category.value = pCategory;
  const pLocation = MC.param('location');
  if (pLocation) MC.$('#location').value = pLocation.slice(0, 150);

  // Suggestions for the location field: work zones and closed roads
  MC.api.getClosures().then((closures) => {
    const names = MC.ZONES.concat(closures.map((c) => c.roadName));
    MC.$('#location-options').innerHTML = Array.from(new Set(names)).map((n) => `<option value="${MC.esc(n)}">`).join('');
  }).catch(() => { /* suggestions are optional */ });

  // Character counter
  const updateCount = () => { count.textContent = `${desc.value.length.toLocaleString('en')} of 1,000 characters`; };
  desc.addEventListener('input', updateCount);
  updateCount();

  // Photo preview (FR07)
  let objectUrl = null;
  photo.addEventListener('change', () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    const file = photo.files[0];
    if (file && file.type.startsWith('image/')) {
      objectUrl = URL.createObjectURL(file);
      previewImg.src = objectUrl;
      preview.hidden = false;
    } else {
      preview.hidden = true;
    }
  });
  MC.$('#photo-remove').addEventListener('click', () => {
    photo.value = '';
    preview.hidden = true;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    photo.focus();
  });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fields = MC.form.values(form);
    const file = photo.files[0] || null;

    // FR08: check required fields before sending
    if (MC.form.showErrors(form, MC.rules.feedback(fields, file))) return;

    MC.form.busy(btn, true, 'Submitting\u2026');
    try {
      const result = await MC.api.submitFeedback(fields, file);
      window.location.href = 'confirmation.html?ref=' + encodeURIComponent(result.referenceNo);
    } catch (err) {
      MC.form.busy(btn, false);
      // Server-side errors come back with the same field names; input is kept
      if (err.fieldErrors) MC.form.showErrors(form, err.fieldErrors);
      else MC.toast(err.message || 'Your feedback could not be sent. Try again.');
    }
  });
});
