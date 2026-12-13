export const designs = {
 classic: {name:"Broadsheet",ink:"#1e1c18",accent:"#ac2c27",paper:"#ffffff",description:"Blackletter masthead and traditional columns"},
 garden: {name:"Garden",ink:"#21493c",accent:"#65754a",paper:"#faf9ee",description:"Fine green frame and centered typography"},
 modern: {name:"City press",ink:"#142a62",accent:"#244cba",paper:"#ffffff",description:"Bold blue headlines above the photographs"},
 rose: {name:"Rose album",ink:"#682444",accent:"#96344d",paper:"#fff2ef",description:"Inset photos and a soft, rounded border"},
 night: {name:"Evening",ink:"#fdf8eb",accent:"#e3be82",paper:"#17253a",description:"Dark pages with gold rules, best for digital reading"}
} as const;
export type Design=keyof typeof designs;
export function printOptions(input:unknown){
 const raw=(input??{}) as Record<string,unknown>;
 const design:Design=typeof raw.design==="string"&&Object.hasOwn(designs,raw.design)?raw.design as Design:"classic";
 return {design,mono:raw.mono===true,solo:raw.solo===true};
}
