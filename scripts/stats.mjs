// Draws stats-{light,dark}.svg from the GitHub API.
// Usage: GITHUB_TOKEN=... node scripts/stats.mjs <user> <output folder>
import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { line, sheet, text, textWidth, themes } from "./draw.mjs";

const LANGUAGES_SHOWN = 5;
// Left out of the languages: editor configuration, not a project
const NOT_PROJECTS = ["nvim"];
const SHORT_NAMES = { "Jupyter Notebook": "Jupyter" };

const QUERY = `query ($login: String!, $after: String) {
	user(login: $login) {
		contributionsCollection {
			contributionCalendar {
				totalContributions
				weeks { contributionDays { date contributionCount } }
			}
		}
		repositories(first: 100, after: $after, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
			pageInfo { hasNextPage endCursor }
			nodes { name languages(first: 50) { edges { size node { name } } } }
		}
	}
}`;

async function request(token, variables) {
	const response = await fetch("https://api.github.com/graphql", {
		method: "POST",
		headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
		body: JSON.stringify({ query: QUERY, variables }),
	});
	if (!response.ok) throw new Error(`GitHub API: ${response.status} ${await response.text()}`);
	const { data, errors } = await response.json();
	if (errors || !data?.user) throw new Error(`GitHub API: ${JSON.stringify(errors ?? "user not found")}`);
	return data.user;
}

export async function load(login, token) {
	const user = await request(token, { login });
	const repositories = [...user.repositories.nodes];
	for (let page = user.repositories.pageInfo; page.hasNextPage; ) {
		const next = (await request(token, { login, after: page.endCursor })).repositories;
		repositories.push(...next.nodes);
		page = next.pageInfo;
	}

	const sizes = new Map();
	for (const { name, languages } of repositories) {
		if (NOT_PROJECTS.includes(name)) continue;
		for (const { size, node } of languages.edges) sizes.set(node.name, (sizes.get(node.name) ?? 0) + size);
	}

	const { totalContributions, weeks } = user.contributionsCollection.contributionCalendar;
	return {
		total: totalContributions,
		weeks: weeks.map(({ contributionDays: days }) => ({
			start: days[0].date,
			counts: days.map((day) => day.contributionCount),
		})),
		repositories: repositories.length,
		languages: [...sizes].map(([name, size]) => ({ name: SHORT_NAMES[name] ?? name, size })).sort((a, b) => b.size - a.size),
	};
}

export function draw({ total, weeks, repositories, languages }, theme) {
	const [width, height, edge] = [840, 400, 12];
	const [left, right] = [44, width - 44];
	const number = (n) => n.toLocaleString("en-US");
	const label = { size: 16, fill: theme.muted };
	const body = [];

	// Figures
	const activeDays = weeks.flatMap((w) => w.counts).filter(Boolean).length;
	body.push(text(number(total), left - 3, 88, { size: 64, weight: 600, fill: theme.ink }));
	body.push(text("contributions in the last 12 months", left, 114, label));
	[
		["active days", activeDays, right - 170],
		["public repositories", repositories, right],
	].forEach(([name, value, x]) => {
		body.push(text(number(value), x, 88, { size: 32, weight: 600, fill: theme.ink, anchor: "end" }));
		body.push(text(name, x, 114, { ...label, anchor: "end" }));
	});

	// Contributions per week
	const [top, base] = [160, 254];
	const slot = (right - left) / weeks.length;
	const barWidth = Math.min(slot - 3, 24);
	const sums = weeks.map((w) => w.counts.reduce((a, b) => a + b, 0));
	const peak = Math.max(...sums, 1);
	const peakAt = sums.indexOf(peak);
	body.push(line(left, base + 0.5, right, base + 0.5, theme.line));
	sums.forEach((sum, i) => {
		if (!sum) return;
		const h = Math.max((sum / peak) * (base - top), 2);
		const r = Math.min(4, h, barWidth / 2);
		const x = left + i * slot + (slot - barWidth) / 2;
		const f = (n) => n.toFixed(1);
		body.push(
			`<path fill="${theme.accent}" d="M${f(x)} ${base}v${f(r - h)}q0 ${-r} ${r} ${-r}h${f(barWidth - 2 * r)}q${r} 0 ${r} ${r}v${f(h - r)}z"/>`,
		);
	});
	if (peakAt >= 0) {
		const x = left + (peakAt + 0.5) * slot;
		const anchor = x > right - 60 ? "end" : x < left + 60 ? "start" : "middle";
		const at = { start: left, middle: x, end: right }[anchor];
		body.push(text(`${number(peak)} in a week`, at, top - 9, { size: 16, fill: theme.ink, anchor }));
	}

	// Month names, where a new month begins and there is room for the name
	let last = -Infinity;
	weeks.forEach(({ start }, i) => {
		const month = start.slice(0, 7);
		const x = left + i * slot;
		if (i === 0 || month === weeks[i - 1].start.slice(0, 7) || x - last < 44 || x > right - 28) return;
		body.push(text(new Date(start).toLocaleString("en-US", { month: "short", timeZone: "UTC" }), x, base + 22, label));
		last = x;
	});

	// Languages
	const blockTop = 298;
	const sum = languages.reduce((a, l) => a + l.size, 0);
	const shown = languages.slice(0, LANGUAGES_SHOWN);
	const gap = 28;
	const column = (right - left - gap * (LANGUAGES_SHOWN - 1)) / LANGUAGES_SHOWN;
	body.push(line(edge, blockTop, width - edge, blockTop, theme.line, 1.5));
	body.push(text("Languages in public projects, by code size", left, blockTop + 26, label));
	shown.forEach(({ name, size }, i) => {
		const x = left + i * (column + gap);
		const share = size / sum;
		const percent = share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`;
		const room = column - textWidth(percent, { size: 18 }) - 8;
		const nameSize = Math.min(18, (18 * room) / textWidth(name, { size: 18 }));
		body.push(text(name, x, blockTop + 56, { size: nameSize, fill: theme.ink }));
		body.push(text(percent, x + column, blockTop + 56, { size: 18, fill: theme.ink, anchor: "end" }));
		body.push(`<rect x="${x}" y="${blockTop + 66}" width="${column}" height="6" rx="3" fill="${theme.faint}"/>`);
		body.push(
			`<rect x="${x}" y="${blockTop + 66}" width="${Math.max(column * share, 6).toFixed(1)}" height="6" rx="3" fill="${theme.accent}"/>`,
		);
	});

	const title =
		`${number(total)} contributions in the last 12 months, ${number(activeDays)} active days, ${number(repositories)} public repositories. ` +
		`Languages: ${shown.map((l) => `${l.name} ${Math.round((l.size / sum) * 100)}%`).join(", ")}`;
	return sheet({ width, height, theme, title, body });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [login, out] = process.argv.slice(2);
	const token = process.env.GITHUB_TOKEN;
	if (!login || !out || !token) throw new Error("Usage: GITHUB_TOKEN=... node scripts/stats.mjs <user> <output folder>");
	const data = await load(login, token);
	console.log(JSON.stringify(data));
	mkdirSync(out, { recursive: true });
	for (const [mode, theme] of Object.entries(themes)) writeFileSync(`${out}/stats-${mode}.svg`, draw(data, theme));
}
