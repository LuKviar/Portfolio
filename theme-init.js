/* Thème appliqué avant l'affichage pour éviter un flash (chargé de façon bloquante dans <head>) */
(function () {
    try {
        var t = localStorage.getItem('lv-theme');
        if (t === 'jour' || t === 'nuit') document.documentElement.setAttribute('data-theme', t);
    } catch (e) {}
    document.documentElement.classList.add('js');
})();
