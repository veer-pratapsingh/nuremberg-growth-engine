"use client";
import { Elevator } from "@lucasmarkes/hairline/react";
export const Lift = ({ dark }: { dark?: boolean }) => <Elevator play theme={dark ? "dark" : "light"} label="Strichzeichnung: Ein Aufzug fährt zu der Etage, auf die der Mauszeiger zeigt." className="w-full" />;
