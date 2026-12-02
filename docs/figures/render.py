"""Render the documentation figures at 2× their design resolution."""

from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

OUTPUT = Path(__file__).resolve().parent
PAPER = "#f1f5fa"
WHITE = "#ffffff"
INK = "#122239"
MUTED = "#42566e"
LINE = "#c4d1df"
BLUE = "#2459ad"
BLUE_WASH = "#eaf2ff"
TEAL = "#086d60"
TEAL_WASH = "#e4f5f0"
AMBER = "#82510e"
AMBER_WASH = "#fff2d9"
SLATE = "#496382"
WIDTH = 1600

plt.rcParams.update({"font.family": "DejaVu Sans", "svg.fonttype": "none"})


def canvas(height, title, subtitle):
    fig = plt.figure(figsize=(WIDTH / 100, height / 100), facecolor=PAPER)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set(xlim=(0, WIDTH), ylim=(height, 0))
    ax.set_axis_off()
    text(ax, 64, 75, title, 36, INK, "bold")
    text(ax, 66, 127, subtitle, 16, MUTED)
    return fig, ax


def text(ax, x, y, label, size, color=INK, weight="normal", align="left"):
    ax.text(x, y, label, fontsize=size, color=color, weight=weight,
            ha=align, va="center", linespacing=1.4, zorder=5)


def box(ax, x, y, width, height, fill=WHITE, border=LINE, radius=17):
    patch = FancyBboxPatch(
        (x, y), width, height, boxstyle=f"round,pad=0,rounding_size={radius}",
        facecolor=fill, edgecolor=border, linewidth=1.0, zorder=2,
    )
    ax.add_patch(patch)


def card(ax, x, y, width, height, title, lines, color=BLUE, fill=WHITE):
    box(ax, x, y, width, height, fill)
    ax.plot([x + 23, x + 52], [y + 22, y + 22], color=color, linewidth=2.7,
            solid_capstyle="round", zorder=4)
    text(ax, x + 23, y + 54, title, 18, INK, "bold")
    for index, line in enumerate(lines):
        text(ax, x + 23, y + 91 + index * 28, line, 12, MUTED)


def arrow(ax, start, end, color=SLATE, dashed=False):
    ax.add_patch(FancyArrowPatch(
        start, end, arrowstyle="-|>", mutation_scale=16, linewidth=1.5,
        color=color, linestyle="--" if dashed else "-", shrinkA=0, shrinkB=0,
        zorder=3,
    ))


def caption(ax, x, y, label, color=SLATE):
    text(ax, x, y, label, 10.5, color, "bold", "center")


def save(fig, name):
    fig.savefig(OUTPUT / name, dpi=200, facecolor=PAPER)
    plt.close(fig)


def reviewer_overview():
    fig, ax = canvas(
        613, "From prior conversation to a verified change",
        "The application owns memory, search coverage, and evidence checks. Web search is the only external tool.",
    )
    xs = [64, 460, 856, 1252]
    w = 284
    top = 182
    for x, title, detail, accent, fill in [
        (xs[0], "User follow-up", ["Date, topic, or shortlist"], BLUE, WHITE),
        (xs[1], "Recall baseline", ["SQLite history and excerpts"], AMBER, AMBER_WASH),
        (xs[2], "Search in parallel", ["Pricing and release sources"], BLUE, BLUE_WASH),
        (xs[3], "Cited answer", ["Earlier chat and web evidence"], TEAL, TEAL_WASH),
    ]:
        card(ax, x, top, w, 124, title, detail, accent, fill)
    for index, label in enumerate(["resolve", "recheck", "assemble"]):
        left, right = xs[index] + w, xs[index + 1]
        arrow(ax, (left, 248), (right, 248))
        caption(ax, (left + right) / 2, 228, label)
    text(ax, 64, 355, "Checks for a dated follow-up", 19, INK, "bold")
    checks = [
        (64, "Scope", "Respect the saved shortlist", "Return one outcome per requested check."),
        (563, "Pricing", "Compare equivalent terms", "Check currency, amount, and billing in the quote."),
        (1062, "Releases", "Verify the event date", "Check that the quoted date falls after the baseline."),
    ]
    for x, label, title, detail in checks:
        box(ax, x, 387, 474, 140)
        text(ax, x + 22, 419, label, 12, TEAL, "bold")
        text(ax, x + 22, 453, title, 17, INK, "bold")
        text(ax, x + 22, 489, detail, 12, MUTED)
    text(ax, 64, 568,
         "Exact recall can return directly from SQLite. A failed vendor lookup appears under that vendor's result.",
         13, MUTED)
    save(fig, "design-overview.png")


def architecture():
    fig, ax = canvas(
        1010, "How a dated follow-up becomes a cited answer",
        "The Node.js application owns recall, query budgets, and evidence checks. Web search is its only external tool.",
    )
    xs = [64, 460, 856, 1252]
    w = 284
    text(ax, 64, 190, "Turn pipeline", 19, INK, "bold")
    card(ax, xs[0], 225, w, 168, "Browser chat",
         ["Question and local time zone", "Progress and clickable links"])
    card(ax, xs[1], 225, w, 168, "Turn controller",
         ["Resolve the date and topic", "Pick the work this turn needs"], TEAL, TEAL_WASH)
    card(ax, xs[2], 225, w, 168, "Search planner",
         ["Split work by entity", "Limit calls and retries"])
    card(ax, xs[3], 225, w, 168, "Web search",
         ["Official pricing pages", "Dated announcements"], BLUE, BLUE_WASH)
    for index, label in enumerate(["question", "research", "queries"]):
        left, right = xs[index] + w, xs[index + 1]
        arrow(ax, (left, 309), (right, 309))
        caption(ax, (left + right) / 2, 287, label)

    card(ax, xs[0], 540, w, 168, "SQLite history",
         ["Original messages and dates", "Saved source excerpts"], AMBER, AMBER_WASH)
    card(ax, xs[1], 540, w, 168, "Cited answer",
         ["Link to the original chat", "Show findings and gaps"], TEAL, TEAL_WASH)
    card(ax, xs[2], 540, w, 168, "Compare evidence",
         ["Align plan and billing terms", "Check each change claim"], TEAL)
    card(ax, xs[3], 540, w, 168, "Source results",
         ["Excerpts, URLs, and dates", "Coverage and failures"])

    arrow(ax, (165, 393), (165, 540), AMBER, dashed=True)
    text(ax, 184, 466, "Save question", 11, AMBER, "bold")
    arrow(ax, (310, 540), (510, 393), AMBER, dashed=True)
    caption(ax, 414, 505, "Read prior turns", AMBER)
    arrow(ax, (704, 393), (704, 540), TEAL, dashed=True)
    text(ax, 722, 466, "Recall only", 11, TEAL, "bold")
    arrow(ax, (1394, 393), (1394, 540))
    text(ax, 1413, 466, "Results", 11, SLATE, "bold")
    for index, label in [(2, "excerpts"), (1, "findings"), (0, "save answer")]:
        left, right = xs[index] + w, xs[index + 1]
        color = AMBER if index == 0 else SLATE
        arrow(ax, (right, 625), (left, 625), color, dashed=index == 0)
        caption(ax, (left + right) / 2, 601, label, color)

    text(ax, 64, 768, "How much work does a turn need?", 19, INK, "bold")
    modes = [
        ("Direct chat", "Recent context and one model response."),
        ("Exact recall", "Read original messages by local date."),
        ("Current research", "Search and cite fresh web evidence."),
        ("Re-verification", "Compare the baseline with fresh evidence."),
    ]
    for index, (title, detail) in enumerate(modes):
        x = 64 + 374 * index
        box(ax, x, 811, 350, 113, WHITE)
        text(ax, x + 19, 846, title, 15, INK, "bold")
        text(ax, x + 19, 882, detail, 10.6, MUTED)
    text(ax, 64, 960,
         "The language model interprets references and writes the answer. The application enforces scope, coverage, and evidence rules.",
         13, MUTED)
    save(fig, "architecture.png")


def crm_evidence():
    fig, ax = canvas(
        1010, "One shortlist, five evidence outcomes",
        "Illustrative follow-up about five CRMs for a 20-person sales team. Vendors and prices are fictional.",
    )
    for (x, title, detail, color, fill) in [
        (64, "Recover the shortlist", ["Retrieve the final five from", "the previous conversation."], AMBER, AMBER_WASH),
        (563, "Check each vendor", ["Look for today’s facts and", "dated pricing or release news."], BLUE, BLUE_WASH),
        (1062, "Account for all five", ["Report the result and link", "the evidence for every finding."], TEAL, TEAL_WASH),
    ]:
        card(ax, x, 184, 474, 158, title, detail, color, fill)
    arrow(ax, (538, 260), (563, 260))
    arrow(ax, (1037, 260), (1062, 260))

    text(ax, 64, 397, "Example evidence matrix", 20, INK, "bold")
    box(ax, 64, 444, 1472, 447)
    columns = (92, 325, 715, 1130)
    for x, label in zip(columns, ("Vendor", "Earlier conversation or evidence",
                                  "Current page or dated event", "What the agent reports")):
        text(ax, x, 480, label, 13, INK, "bold")
    rows = [
        ("Alder", "$20 per seat per month", "$24 per seat per month, same terms", "Price increased by $4", TEAL, TEAL_WASH),
        ("Birch", "Team routing absent", "Dated release adds team routing", "Relevant release", TEAL, TEAL_WASH),
        ("Cedar", "$30 per seat per month", "Same plan, terms, and price", "Same observed price", BLUE, BLUE_WASH),
        ("Dogwood", "Shortlisted for reporting", "No relevant release in sources checked", "No release found", BLUE, BLUE_WASH),
        ("Elm", "No comparable earlier price", "$18 per seat per month today", "Change unverified", AMBER, AMBER_WASH),
    ]
    for index, (vendor, old, new, status, accent, fill) in enumerate(rows):
        y = 535 + index * 72
        ax.plot([92, 1510], [y - 29, y - 29], color=LINE, linewidth=0.65, zorder=3)
        for x, entry in zip(columns, (vendor, old, new)):
            text(ax, x, y + 2, entry, 12.3, INK if x == 92 else MUTED, "bold" if x == 92 else "normal")
        box(ax, 1128, y - 21, 355, 47, fill, fill, 10)
        text(ax, 1147, y + 2, status, 12.3, accent, "bold")
    text(ax, 64, 946, "An undated current price can answer what it costs today. A change still needs historical or dated evidence.",
         14, MUTED)
    save(fig, "crm-evidence.png")


def latency():
    fig, ax = canvas(
        900, "Latency targets by turn type",
        "Proposed 95th-percentile completion targets. The bars are planning values. Measured results are pending.",
    )
    box(ax, 64, 187, 1040, 575)
    box(ax, 1132, 187, 404, 575)
    text(ax, 92, 234, "Target completion time", 20, INK, "bold")
    text(ax, 1159, 234, "Where the time goes", 19, INK, "bold")

    chart = fig.add_axes([0.205, 0.305, 0.455, 0.42])
    labels = ["Exact recall", "Direct chat", "Ordinary search", "Multi-entity recheck"]
    values = [0.5, 3, 8, 15]
    colors = [TEAL, TEAL, BLUE, BLUE]
    chart.barh(range(len(labels)), values, color=colors, height=0.43)
    chart.set(xlim=(0, 16.4), ylim=(3.64, -0.64), xticks=[0, 3, 6, 9, 12, 15])
    chart.set_yticks(range(len(labels)), labels)
    chart.grid(axis="x", color="#dce5ef", linewidth=0.9)
    chart.set_axisbelow(True)
    chart.tick_params(axis="y", length=0, labelsize=13, pad=12, colors=INK)
    chart.tick_params(axis="x", length=0, labelsize=11, pad=10, colors=MUTED)
    chart.set_xlabel("Seconds", fontsize=11, labelpad=9, color=MUTED)
    for spine in chart.spines.values():
        spine.set_visible(False)
    for index, value in enumerate(values):
        chart.text(value + 0.20, index, f"{value:g} s", va="center", fontsize=12,
                   weight="bold", color=colors[index])

    notes = [
        ("Exact recall", "Indexed SQLite lookup"),
        ("Direct chat", "Single model response"),
        ("Ordinary search", "Bounded search and synthesis"),
        ("Multi-entity recheck", "Recall, parallel search, and validation"),
    ]
    for index, (title, detail) in enumerate(notes):
        y = 307 + index * 101
        if index:
            ax.plot([1160, 1508], [y - 34, y - 34], color=LINE, linewidth=0.7, zorder=3)
        ax.scatter([1164], [y], color=colors[index], s=36, zorder=4)
        text(ax, 1182, y, title, 14, INK, "bold")
        text(ax, 1182, y + 34, detail, 10.8, MUTED)

    box(ax, 64, 799, 1472, 52, BLUE_WASH, BLUE_WASH, 10)
    text(ax, 86, 825, "Evaluation also records first useful output, p50, sample size, and cold versus warm runs.",
         12, MUTED)
    save(fig, "latency-targets.png")


if __name__ == "__main__":
    reviewer_overview()
    architecture()
    crm_evidence()
    latency()
