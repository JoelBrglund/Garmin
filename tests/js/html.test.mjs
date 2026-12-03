// The h`` tagged template (escaping by default), raw(), joinHtml(), setHtml() and the HTML builders in html.js.
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { tinyData, useData } from "./helpers.mjs";
import * as X from "../../site/js/html.js";

const { h, raw, joinHtml, setHtml, isHtml } = X;
const evil = `<script>alert("x")</script> & 'q' "d"`;
const evilEsc = "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;q&#39; &quot;d&quot;";

beforeEach(() => useData(tinyData()));

describe("h``", () => {
  test("escapes < > & quotes in every interpolated string", () => {
    assert.equal(String(h`<b>${evil}</b>`), `<b>${evilEsc}</b>`);
    assert.equal(String(h`<a title="${evil}">x</a>`), `<a title="${evilEsc}">x</a>`);
  });
  test("static template text is left alone", () => {
    assert.equal(String(h`<p class="a">it's & fine</p>`), `<p class="a">it's & fine</p>`);
  });
  test("returns an Html value that isHtml recognises (plain strings do not count)", () => {
    assert.equal(isHtml(h`x`), true);
    assert.equal(isHtml(raw("x")), true);
    assert.equal(isHtml("x"), false);
    assert.equal(isHtml({ s: "x" }), false);
  });
  test("numbers, booleans, null and undefined are text", () => {
    assert.equal(String(h`${0}|${12.5}|${-3}|${true}|${null}|${undefined}`), "0|12.5|-3|true||");
  });
  test("a nested h`` is not escaped again", () => {
    const inner = h`<i>${evil}</i>`;
    assert.equal(String(h`<p>${inner}</p>`), `<p><i>${evilEsc}</i></p>`);
  });
  test("an array of h`` is inserted with nothing between the items", () => {
    const list = ["a", "<b>", "c&"].map((t) => h`<li>${t}</li>`);
    assert.equal(String(h`<ul>${list}</ul>`), "<ul><li>a</li><li>&lt;b&gt;</li><li>c&amp;</li></ul>");
    assert.equal(String(h`<ul>${[]}</ul>`), "<ul></ul>");
  });
  test("an array of plain strings is escaped item by item; nested arrays and mixed arrays work", () => {
    assert.equal(String(h`${["<a>", "b"]}`), "&lt;a&gt;b");
    assert.equal(String(h`${[[h`<i>1</i>`, "<"], h`<i>2</i>`]}`), "<i>1</i>&lt;<i>2</i>");
  });
  test("raw() is inserted as it is (only for fixed markup)", () => {
    assert.equal(String(h`<td>${raw("<small> ms</small>")}</td>`), "<td><small> ms</small></td>");
    assert.equal(String(raw(null)), "");
    assert.equal(String(raw(5)), "5");
  });
  test("a string that merely looks like escaped HTML is escaped again (no decoding)", () => {
    assert.equal(String(h`${"&lt;b&gt;"}`), "&amp;lt;b&amp;gt;");
  });
  test("an HTML-looking string from Garmin can not break out of an attribute or a tag", () => {
    const name = `" onmouseover="alert(1)" x="`;
    const out = String(h`<button aria-label="Add ${name}">go</button>`);
    assert.ok(!out.includes('" onmouseover="'));
    assert.equal(out, `<button aria-label="Add &quot; onmouseover=&quot;alert(1)&quot; x=&quot;">go</button>`);
  });
  test("objects are text via String() (never inserted as markup)", () => {
    assert.equal(String(h`${{ toString: () => "<b>" }}`), "&lt;b&gt;");
  });
  test("an empty template is empty HTML", () => assert.equal(String(h``), ""));
  test("uses the cooked template strings (escape sequences in the template are resolved)", () => {
    assert.equal(String(h`a\tb${"x"}`), "a\tbx");
  });
});

describe("joinHtml", () => {
  test("joins escaped items with an escaped separator", () => {
    assert.equal(String(joinHtml(["a", h`<b>b</b>`, "<c>"], ", ")), "a, <b>b</b>, &lt;c&gt;");
    assert.equal(String(joinHtml([], ", ")), "");
    assert.equal(String(joinHtml(["a", "b"])), "ab");
  });
  test("the result is HTML, so h`` inserts it untouched", () => {
    assert.equal(String(h`<p>${joinHtml(["x", "<y>"], " / ")}</p>`), "<p>x / &lt;y&gt;</p>");
  });
});

describe("setHtml", () => {
  test("writes innerHTML for h`` and raw() values", () => {
    const el = { innerHTML: "old" };
    setHtml(el, h`<b>${"<x>"}</b>`);
    assert.equal(el.innerHTML, "<b>&lt;x&gt;</b>");
    setHtml(el, raw("<i>r</i>"));
    assert.equal(el.innerHTML, "<i>r</i>");
  });
  test("refuses plain strings, numbers, null and arrays and leaves the element alone", () => {
    const el = { innerHTML: "old" };
    for (const bad of ["<b>x</b>", "", 5, null, undefined, [h`x`], { s: "<b>" }]) {
      assert.throws(() => setHtml(el, bad), TypeError);
    }
    assert.equal(el.innerHTML, "old");
  });
});

describe("builders", () => {
  test("status(): colour by Garmin quality, text escaped, empty without a key", () => {
    assert.equal(String(X.status("GOOD")), `<span class="status good">Good</span>`);
    assert.equal(String(X.status("poor_hrv")), `<span class="status critical">Poor HRV</span>`);
    assert.equal(String(X.status("WEIRD", "<b>")), `<span class="status ">&lt;b&gt;</span>`);
    assert.equal(X.status(null), "");
  });
  test("rows(): skips empty values, escapes labels, keeps Html values, 'No data' when nothing is left", () => {
    assert.equal(String(X.rows([["A<", "1"], ["B", null], ["C", undefined], ["D", "–"], ["E", ""], ["F", h`<b>x</b>`], ["G", "<i>"]])),
      `<div class="rows"><div class="row"><span>A&lt;</span><span>1</span></div><div class="row"><span>F</span><span><b>x</b></span></div><div class="row"><span>G</span><span>&lt;i&gt;</span></div></div>`);
    assert.equal(String(X.rows([["A", null]])), `<p class="empty">No data.</p>`);
    assert.equal(X.rowItems([["a", 0], ["b", "–"]]).length, 1);
  });
  test("tile(): label escaped, value and sub as given, sub/extra optional", () => {
    assert.equal(String(X.tile("L&", "5", "sub")), `<div class="tile"><div class="label">L&amp;</div><div class="value">5</div><div class="sub">sub</div></div>`);
    assert.equal(String(X.tile("L", h`5<small> ms</small>`)), `<div class="tile"><div class="label">L</div><div class="value">5<small> ms</small></div></div>`);
    assert.match(String(X.tile("L", "v", "", h`<i>x</i>`)), /<\/div><i>x<\/i><\/div>$/);
  });
  test("meter(): clamps to 0-100 %", () => {
    assert.match(String(X.meter(1.5)), /width:100%/);
    assert.match(String(X.meter(-1)), /width:0%/);
    assert.match(String(X.meter(0.25, "red")), /width:25%;background:red/);
  });
  test("gaugeHtml(): label escaped, positions in percent", () => {
    const g = String(X.gaugeHtml(1, 0.8, 1.5, 2, `a "b"`));
    assert.match(g, /aria-label="a &quot;b&quot;"/);
    assert.match(g, /left:50\.0%/);
    assert.match(g, /normal 0\.8–1\.5×/);
  });
  test("stackBar(): empty when all zero; titles and legend labels escaped", () => {
    assert.equal(X.stackBar([{ label: "a", value: 0, color: "red" }]), "");
    const s = String(X.stackBar([{ label: "<a>", value: 3, color: "red", text: "3 h" }, { label: "b", value: 0, color: "blue" }]));
    assert.ok(s.includes(`title="&lt;a&gt;"`));
    assert.ok(s.includes(`<span style="flex:3 1 0;background:red"`));
    assert.ok(!s.includes(`flex:0 1 0`));
    assert.ok(s.includes("<b>3 h</b>") && s.includes("<b>0</b>"));
  });
  test("ringHtml(): score text, or a dash and 'not available' without one", () => {
    assert.match(String(X.ringHtml(72)), /aria-label="Readiness 72 out of 100"[\s\S]*>72<\/span>/);
    assert.match(String(X.ringHtml(null)), /not available[\s\S]*>–<\/span>/);
    assert.match(String(X.ringHtml(30)), /var\(--critical\)/);
  });
  test("statusBadge(): label escaped, big variant", () => {
    assert.equal(String(X.statusBadge({ tone: "good", label: "A<B" }, true)), `<span class="status good ts-big">A&lt;B</span>`);
  });
  test("bandColor", () => {
    assert.deepEqual([80, 60, 45, 10].map(X.bandColor), ["var(--good)", "var(--warning)", "var(--serious)", "var(--critical)"]);
  });
});
