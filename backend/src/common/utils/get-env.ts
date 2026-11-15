export const getEnv = (key: string, defaultValue: string = ""): string => {
  const value = process.env[key];
  if (value === undefined || value === "") {
    if (defaultValue !== undefined && defaultValue !== "") {
      return defaultValue;
    }
    throw new Error(`Environment variable ${key} is not set`);
  }
  return value;
};

export const getOptionalEnv = (
  key: string,
  defaultValue: string = ""
): string => {
  const value = process.env[key];
  return value !== undefined && value !== "" ? value : defaultValue;
};
