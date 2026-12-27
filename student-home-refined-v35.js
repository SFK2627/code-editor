/* G8Code Student Home refinement: read-only bridge to the existing recitation API.
   No new collections, auth rules, stored grades, project or lesson writes. */
(() => {
  'use strict';
  const home = document.getElementById('studentHomeScreen');
  const total = document.getElementById('studentHomeRecitationTotal');
  const info = document.getElementById('studentHomeRecitationInfo');
  const grade = document.getElementById('studentHomeGrade');
  if (!home || !total || !info) return;
  let activeKey = '';
  let cacheKey = '';
  let cachedAt = 0;
  let cachedValue = '—';
  let cachedCaption = 'All-time total points';
  let token = 0;

  const visible = () => !home.classList.contains('hidden') && document.body.classList.contains('student-home-active');
  const studentSession = () => {
    // appSession is an existing top-level lexical binding from script.js.
    if (typeof appSession === 'undefined' || appSession?.mode !== 'student') return null;
    return appSession.student || null;
  };
  const studentKey = student => String(student?.studentIdNormalized || student?.studentId || student?.id || '').trim()
    || String(student?.name || student?.studentName || '').trim();
  const setValue = (value, caption = 'All-time total points') => {
    total.textContent = String(value);
    info.textContent = caption;
  };
  const updateGradeAppearance = () => {
    if (!grade) return;
    const value = (grade.textContent || '').trim();
    grade.classList.toggle('sh-word-value', value.length > 7 || /[^0-9.]/.test(value));
    grade.classList.toggle('sh-very-long', value.length > 13);
  };

  async function updateRecitation() {
    updateGradeAppearance();
    if (!visible()) {
      token++;
      activeKey = '';
      setValue('—');
      return;
    }
    const student = studentSession();
    const api = window.MCS_RECITATION_STATUS_API;
    if (!student || !api || typeof api.getStudentTermStatus !== 'function') {
      setValue('—', 'Points unavailable');
      return;
    }
    const academicTerm = String(api.currentTerm?.()?.academicTerm || '').trim();
    const key = `${studentKey(student)}:${academicTerm}`;
    if (key === activeKey) return;
    activeKey = key;
    if (key === cacheKey && Date.now() - cachedAt < 90000) {
      setValue(cachedValue, cachedCaption);
      return;
    }
    const current = ++token;
    setValue('—', 'Checking points…');
    try {
      const result = await api.getStudentTermStatus(student, {academicTerm});
      if (current !== token || !visible() || activeKey !== key || studentKey(studentSession()) !== studentKey(student)) return;
      if (result?.status === 'ok' && Number.isFinite(Number(result.totalPoints))) {
        setValue(Math.max(0, Number(result.totalPoints)));
      } else if (result?.status === 'no-record') {
        setValue(0, 'No recitation record yet');
      } else {
        setValue('—', 'Points unavailable');
      }
      cacheKey = key;
      cachedAt = Date.now();
      cachedValue = total.textContent;
      cachedCaption = info.textContent;
    } catch (_) {
      if (current !== token || !visible() || activeKey !== key) return;
      setValue('—', 'Points unavailable');
      // Do not cache a transient failure as a valid point total.
      cacheKey = '';
    }
  }
  new MutationObserver(updateRecitation).observe(home, {attributes:true,attributeFilter:['class']});
  new MutationObserver(updateRecitation).observe(document.body, {attributes:true,attributeFilter:['class']});
  const termLabel = document.getElementById('studentHomeCurrentTerm');
  if (termLabel) new MutationObserver(updateRecitation).observe(termLabel, {childList:true,characterData:true,subtree:true});
  if (grade) new MutationObserver(updateGradeAppearance).observe(grade, {childList:true,characterData:true,subtree:true});
  updateRecitation();
})();
