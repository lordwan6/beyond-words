// dom.js — ekran parçaları oluşturmak için küçük yardımcılar.

/** Güvenli DOM oluşturucu: metinleri her zaman textNode olarak ekler (XSS'e karşı). */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/**
 * SVG çizimi oluşturur. `inner` SADECE bu projedeki sabit çizimlerden gelir;
 * öğrencinin yazdığı metin buraya asla verilmez.
 */
export function svg(viewBox, inner, cls = "") {
  const t = document.createElement("template");
  t.innerHTML = `<svg viewBox="${viewBox}" class="${cls}" aria-hidden="true" focusable="false">${inner}</svg>`;
  return t.content.firstElementChild;
}

export const prefersReducedMotion = () =>
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
