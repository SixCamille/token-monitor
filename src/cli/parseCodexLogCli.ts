import {
  parseCodexLog,
  parseMostRecentCodexLogForDay,
  scanCodexLogsForDay,
  scanCodexLogsForMonth,
} from "../core/parseCodexLog.js";

type CliOptions = {
  filePath?: string;
  rootPath?: string;
  day?: string;
  month?: string;
};

async function main(): Promise<void> {
  const options = parseCliOptions(process.argv.slice(2));
  const result = await runParser(options);

  if (!result) {
    console.error("No Codex JSONL log found for today.");
    process.exitCode = 1;
    return;
  }

  console.log(JSON.stringify(result, null, 2));
}

async function runParser(options: CliOptions): Promise<unknown> {
  if (options.month) {
    return scanCodexLogsForMonth(options.month, options.rootPath);
  }

  if (options.day) {
    return scanCodexLogsForDay(parseDay(options.day), options.rootPath);
  }

  if (options.filePath) {
    return parseCodexLog(options.filePath);
  }

  return parseMostRecentCodexLogForDay(new Date(), options.rootPath);
}

function parseCliOptions(args: string[]): CliOptions {
  const options: CliOptions = {};

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    if (arg === "--root") {
      options.rootPath = readOptionValue(args, index, "--root");
      index += 1;
      continue;
    }

    if (arg === "--day") {
      options.day = readOptionValue(args, index, "--day");
      index += 1;
      continue;
    }

    if (arg === "--month") {
      options.month = readOptionValue(args, index, "--month");
      index += 1;
      continue;
    }

    if (arg?.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    }

    options.filePath = arg;
  }

  if (options.day && options.month) {
    throw new Error("Use either --day or --month, not both.");
  }

  if (options.filePath && (options.day || options.month)) {
    throw new Error("Use either a file path or a scan option, not both.");
  }

  return options;
}

function readOptionValue(args: string[], index: number, optionName: string): string {
  const value = args[index + 1];

  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${optionName}.`);
  }

  return value;
}

function parseDay(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    throw new Error(`Invalid day "${value}". Expected YYYY-MM-DD.`);
  }

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);

  return new Date(year, monthIndex, day);
}

function printHelp(): void {
  console.log([
    "Usage:",
    "  npm.cmd run parse:codex",
    "  npm.cmd run parse:codex -- <file.jsonl>",
    "  npm.cmd run parse:codex -- --day YYYY-MM-DD [--root C:\\Users\\user\\.codex]",
    "  npm.cmd run parse:codex -- --month YYYY-MM [--root C:\\Users\\user\\.codex]",
    "",
    "Notes:",
    "  --root accepts either the Codex home folder or its sessions folder.",
  ].join("\n"));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
