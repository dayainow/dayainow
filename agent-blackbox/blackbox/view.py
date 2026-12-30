"""Render a self-contained, script-free comparison from validated demo results."""

from html import escape
from pathlib import Path

from .compare import evidence_note, source_position


def _text(value: object) -> str:
    """Treat every value from an event as text, including hidden control codes."""
    return escape("".join(
        ch if ch.isprintable() or ch == "\n" else ascii(ch)[1:-1]
        for ch in str(value)
    ))


def _row(row: dict, comparison: dict) -> str:
    marker = ""
    if row["seq"] == comparison["first_observation"]:
        marker = "첫 관측 차이"
    elif row["seq"] == comparison["first_impact"]:
        marker = "첫 업무 영향"
    style = "marked" if marker else ""
    if row["changed"]:
        style += " changed"
    number = _text(str(row["seq"]).zfill(2))
    if row["left_seq"] != row["right_seq"]:
        number = ""
        marker = " · ".join(filter(None, (marker, source_position(row))))
    return f"""
    <details class="{style}">
      <summary class="grid">
        <span class="step"><span class="number">{number}</span>
          <span>{_text(row['step'])}<small>{_text(marker)}</small></span>
        </span>
        <span class="left">{_text(row['left'])}</span>
        <span class="right">{_text(row['right'])}</span>
        <span class="mode">{_text(row['mode'])}</span>
      </summary>
      <div class="evidence">
        <div>{_text(comparison['left_label'])}<pre>{_text(row['left_raw'])}</pre></div>
        <div>{_text(comparison['right_label'])}<pre>{_text(row['right_raw'])}</pre></div>
      </div>
    </details>"""


def _panel(index: int, comparison: dict) -> str:
    rows = "".join(_row(row, comparison) for row in comparison["rows"])
    changed = comparison["left_decision"] != comparison["right_decision"]
    note = ("바꾼 응답은 가정입니다. 실제 배송 여부는 알 수 없습니다."
            if comparison["has_substitution"]
            else "판정이 같아도 원시 전표와 중복 제외 건수는 다를 수 있습니다.")
    if evidence := evidence_note(comparison):
        note = f"<strong>{_text(evidence)}</strong><br>{note}"
    return f"""
    <section id="pane-{index}" aria-labelledby="title-{index}">
      <h2 id="title-{index}">{_text(comparison['title'])}</h2>
      <div class="grid verdict">
        <span class="step">최종 판정</span>
        <span class="left">{_text(comparison['left_label'])}
          <strong>{_text(comparison['left_decision'])}</strong>
        </span>
        <span class="right">{_text(comparison['right_label'])}
          <strong class="{'accent' if changed else ''}">{_text(comparison['right_decision'])}</strong>
        </span>
        <span class="mode">처리 방식</span>
      </div>
{rows}
      <p class="note">{note}</p>
    </section>"""


def _legacy(data):
    if not data:
        return ""
    labels = {"empty-last": "마지막 목록이 비어 있음", "missing-first": "첫 목록 누락",
              "missing-last": "마지막 목록 누락", "duplicate-before-missing": "중복 전표 이후 목록 누락"}
    results = {**data["accepted"], **data["rejected"]}
    rows = "".join(f"<li><span>{_text(labels[key])}</span><code>{_text(value)}</code></li>"
                   for key, value in results.items())
    return f"""
    <details class="legacy">
      <summary><span class="mode">이전 기록 · 정상 {len(data['accepted'])}건 재생 · 근거 누락 {len(data['rejected'])}건 차단</span></summary>
      <p>저장된 판정이 같아도 중복 건수나 근거 전표가 다르면 첫 불일치에서 멈춥니다.</p>
      <ul>{rows}</ul>
    </details>"""


def render_html(comparisons: list, metrics: dict, *, heading="입고 판정 비교") -> str:
    """Inline CSS so a saved report can travel independently of the project."""
    css = Path(__file__).with_name("view.css").read_text(encoding="utf-8")
    amounts = {panel["rows"][0][side] for panel in comparisons for side in ("left", "right")}
    context = next(iter(amounts)) if len(amounts) == 1 else "발주·청구량은 각 비교의 첫 행에서 확인하세요."
    controls, panels = [], []
    for i, comparison in enumerate(comparisons):
        css += f"\n#case-{i}:checked ~ #pane-{i} {{ display: block; }}"
        controls.append(f"""
          <input type="radio" name="case" id="case-{i}" aria-controls="pane-{i}" {'checked' if i == 0 else ''}>
          <label for="case-{i}"><span class="number">{i + 1:02}</span>{_text(comparison['title'])}</label>""")
        panels.append(_panel(i, comparison))
    return f"""<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>Agent Blackbox · 입고 판정 비교</title>
  <style>{css}</style>
</head>
<body>
  <header>
    <div class="brand">
      <svg viewBox="0 0 34 30" width="34" height="30" fill="none" aria-hidden="true">
        <path d="M0 8h26M0 15h10l8 8h8" stroke="currentColor" stroke-width="3"/>
        <circle cx="27" cy="8" r="4" fill="currentColor"/>
        <circle cx="27" cy="23" r="4" fill="var(--blue)"/>
      </svg>
      Agent Blackbox
    </div>
    <span>합성 데이터 · 오프라인 규칙 실행</span>
  </header>
  <main>
    <h1>{_text(heading)}</h1>
    <p class="context">PO-17 / INV-17 <span>품목 A · {_text(context)}</span></p>
    <div class="comparisons" role="group" aria-label="비교 사례">
{''.join(controls)}
      <span class="hint">각 단계를 열어 원시 기록을 확인하세요.</span>
{''.join(panels)}
    </div>
  </main>
  <footer>
    <div class="metrics">
      <span>정상 원본 재생 <b>{_text(metrics['passed'])} / {_text(metrics['attempted'])}</b></span>
      <span>외부 호출 <b>{_text(metrics['external_calls'])}건</b></span>
      <span>업무 시스템 쓰기 <b>{_text(metrics['business_writes'])}건</b></span>
    </div>
    <p>손상 사례와 이전 버전 기록은 별도로 검사했습니다. 기록 밖의 시스템 상태와 모델 재호출 결과는 검증하지 않았습니다.</p>
{_legacy(metrics.get("legacy_replay"))}
  </footer>
</body>
</html>
"""
