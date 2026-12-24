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

	return {
		total: user.contributionsCollection.contributionCalendar.totalContributions,
		repositories: repositories.length,
		languages: [...sizes].map(([name, size]) => ({ name: SHORT_NAMES[name] ?? name, size })).sort((a, b) => b.size - a.size),
	};
}

export function draw({ total, repositories, languages }, theme) {
	const [width, height, edge] = [840, 236, 12];
	const [left, right, divider] = [44, width - 44, 372];
	const number = (n) => n.toLocaleString("en-US");
	const label = { size: 17, fill: theme.muted };
	const body = [line(divider, edge, divider, height - edge, theme.line, 1.5)];

	body.push(text(number(total), left - 3, 92, { size: 72, weight: 600, fill: theme.ink }));
	body.push(text("contributions in the last 12 months", left, 118, label));
	body.push(text(number(repositories), left - 1, 176, { size: 36, weight: 600, fill: theme.ink }));
	body.push(text("public repositories", left, 202, label));

	const sum = languages.reduce((a, l) => a + l.size, 0);
	const share = ({ size }) => (size / sum < 0.01 ? "<1%" : `${Math.round((size / sum) * 100)}%`);
	const shown = languages.slice(0, LANGUAGES_SHOWN);
	const x = divider + 32;
	const [barLeft, barRight] = [x + 118, right - 52];
	body.push(text("Languages in public projects, by code size", x, 48, label));
	shown.forEach((language, i) => {
		const y = 82 + i * 30;
		const size = Math.min(19, (19 * 106) / textWidth(language.name, { size: 19 }));
		// Bars are drawn to scale against the largest language
		const length = Math.max((language.size / shown[0].size) * (barRight - barLeft), 4);
		body.push(text(language.name, x, y, { size, fill: theme.ink }));
		body.push(`<path fill="${theme.accent}" d="M${barLeft} ${y - 12}h${(length - 4).toFixed(1)}q4 0 4 4v2q0 4 -4 4h${(4 - length).toFixed(1)}z"/>`);
		body.push(text(share(language), right, y, { size: 19, fill: theme.ink, anchor: "end" }));
	});

	const title =
		`${number(total)} contributions in the last 12 months, ${number(repositories)} public repositories. ` +
		`Languages: ${shown.map((l) => `${l.name} ${share(l)}`).join(", ")}`;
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
