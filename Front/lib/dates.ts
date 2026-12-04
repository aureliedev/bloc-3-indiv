const format = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

export const formaterDate = (iso: string) => format.format(new Date(iso));
