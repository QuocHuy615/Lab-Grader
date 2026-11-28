export const checkerUsage =
  "Usage: checker --data <dataset-folder> --predictions <new-file.jsonl>";
export function checkerArgs(argv: string[]) {
  if (argv.length === 1 && ["--help", "-h"].includes(argv[0]!))
    return undefined;
  const values = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i]!;
    const value = argv[i + 1];
    if (
      !["--data", "--predictions"].includes(flag) ||
      values.has(flag) ||
      !value ||
      value.startsWith("--")
    )
      throw new Error(checkerUsage);
    values.set(flag, value);
  }
  if (values.size !== 2) throw new Error(checkerUsage);
  return {
    data: values.get("--data")!,
    predictions: values.get("--predictions")!,
  };
}
