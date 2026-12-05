/**
 * Filtro instantâneo e acessível do índice público de editais (/editais).
 * Compatível com CSP estrita (arquivo externo, sem eval ou inline handlers).
 */
(function () {
  var searchEl = document.getElementById('editalIndexSearch');
  var searchInput = searchEl instanceof HTMLInputElement ? searchEl : null;
  var list = document.getElementById('editalIndexList');
  var countEl = document.getElementById('editalIndexCount');
  var emptyEl = document.getElementById('editalIndexEmpty');
  var filterButtons = document.querySelectorAll('[data-edital-career-filter]');
  var resetBtn = document.querySelector('[data-edital-filter-reset]');

  if (!searchInput || !list) return;

  var inputNode = searchInput;
  var items = Array.prototype.slice.call(list.children);
  var activeCareer = 'all';

  /** @param {string} value */
  function normalizeText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function applyFilter() {
    var rawQuery = normalizeText(inputNode.value);
    var words = rawQuery ? rawQuery.split(/\s+/) : [];
    var visibleCount = 0;

    for (var i = 0; i < items.length; i++) {
      var li = /** @type {HTMLElement} */ (items[i]);
      var career = li.getAttribute('data-career') || '';
      var haystack = li.getAttribute('data-search') || '';
      var matchesCareer = activeCareer === 'all' || career === activeCareer;
      var matchesWords = true;

      if (matchesCareer && words.length > 0) {
        for (var j = 0; j < words.length; j++) {
          if (haystack.indexOf(words[j]) === -1) {
            matchesWords = false;
            break;
          }
        }
      }

      var visible = matchesCareer && matchesWords;
      li.hidden = !visible;
      if (visible) visibleCount++;
    }

    if (countEl) {
      countEl.textContent =
        visibleCount === 1
          ? '1 edital encontrado'
          : visibleCount + ' editais encontrados';
    }
    if (emptyEl instanceof HTMLElement) {
      emptyEl.hidden = visibleCount > 0;
    }
  }

  /** @param {string} career */
  function setCareer(career) {
    activeCareer = career || 'all';
    for (var i = 0; i < filterButtons.length; i++) {
      var btn = filterButtons[i];
      var value = btn.getAttribute('data-edital-career-filter') || 'all';
      btn.setAttribute('aria-pressed', value === activeCareer ? 'true' : 'false');
    }
    applyFilter();
  }

  inputNode.addEventListener('input', applyFilter);

  for (var i = 0; i < filterButtons.length; i++) {
    filterButtons[i].addEventListener('click', function (event) {
      var target = event.currentTarget;
      if (!(target instanceof Element)) return;
      setCareer(target.getAttribute('data-edital-career-filter') || 'all');
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      inputNode.value = '';
      setCareer('all');
      inputNode.focus();
    });
  }
})();
