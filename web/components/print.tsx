"use client";
export const Print = () => <div className="no-print mt-10 flex flex-wrap gap-3"><button className="btn" onClick={() => window.print()}>Drucken oder als PDF sichern</button><a className="btn btn-quiet" href="/">Zum Rechner</a></div>;
