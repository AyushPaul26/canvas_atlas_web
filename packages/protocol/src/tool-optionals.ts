type Shape={properties?:Record<string,Shape>;anyOf?:Shape[];oneOf?:Shape[];const?:unknown;enum?:unknown[]};
/** Select only a branch whose explicit discriminator is present and matches.
 * Unknown keys/nulls remain untouched so canonical Zod validation still rejects them. */
export function selectObjectSchema<T extends object>(input:T,value:Record<string,unknown>):T{
  const shape=input as Shape;
  const match=[...(shape.anyOf??[]),...(shape.oneOf??[])].find(branch=>{
    const constraints=Object.entries(branch.properties??{}).filter(([,property])=>Object.hasOwn(property,'const')||property.enum);
    return constraints.length>0&&constraints.every(([key,property])=>Object.hasOwn(value,key)&&(Object.hasOwn(property,'const')?value[key]===property.const:property.enum!.includes(value[key])));
  });
  return (match??input) as T;
}
