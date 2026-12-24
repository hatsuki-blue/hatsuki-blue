// Draws assets/header-{light,dark}.svg. Run after editing: node scripts/header.mjs
import { writeFileSync } from "node:fs";
import { line, sheet, text, textWidth, themes } from "./draw.mjs";

const NAME = "Hatsuki";
const CELLS = [
	["School", "National College of Technology"],
	["Location", "Japan"],
	["Fields", "Web, automation, systems"],
];

const [width, height] = [840, 300];
const edge = 12;
const blockTop = 222;

for (const [mode, theme] of Object.entries(themes)) {
	const size = 168;
	const left = 44;
	const baseline = 172;
	const right = width - edge;

	// Lettering guide lines: cap height, x-height and baseline
	const guides = [0.7, 0.511, 0].map((h) => line(edge, baseline - h * size, right, baseline - h * size, theme.faint, 1.5));

	// A timer dial, drawn to the height of the capital H, with centre lines
	const r = (0.7 * size) / 2;
	const [cx, cy] = [right - 44 - r, baseline - r];
	const over = 16;
	const chain = `stroke="${theme.line}" stroke-width="1.5" stroke-dasharray="22 5 4 5"`;
	const dial = [
		`<circle cx="${cx}" cy="${cy}" r="${r - 5}" fill="${theme.sheet}" stroke="${theme.faint}" stroke-width="10"/>`,
		`<path stroke="${theme.accent}" stroke-width="10" stroke-linecap="round" d="M${cx} ${cy - r + 5}A${r - 5} ${r - 5} 0 1 1 ${cx - r + 5} ${cy}"/>`,
		`<path ${chain} d="M${cx - r - over} ${cy}H${cx + r + over}M${cx} ${cy - r - over}V${cy + r + over}"/>`,
	];

	// Title block: each column is as wide as its text needs, the last takes the rest
	const cells = [];
	let x = edge;
	CELLS.forEach(([label, value], i) => {
		if (i) cells.push(line(x, blockTop, x, height - edge, theme.line, 1.5));
		const inset = i ? 18 : left - edge;
		cells.push(text(label, x + inset, blockTop + 25, { size: 17, fill: theme.muted }));
		cells.push(text(value, x + inset, blockTop + 52, { size: 24, fill: theme.ink }));
		x += inset + textWidth(value, { size: 24 }) + 26;
	});

	writeFileSync(
		new URL(`../assets/header-${mode}.svg`, import.meta.url),
		sheet({
			width,
			height,
			theme,
			title: `${NAME}. ${CELLS.map((c) => c.join(": ")).join(", ")}`,
			body: [
				...guides,
				text(NAME, left - 10, baseline, { size, weight: 600, fill: theme.accent }),
				...dial,
				line(edge, blockTop, right, blockTop, theme.line, 1.5),
				...cells,
			],
		}),
	);
}
