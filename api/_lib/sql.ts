// SQL injection protection by construction.
// The database only accepts `Query` objects, and the only way to make one is the
// `sql` tag below. Every `${value}` in a query becomes a numbered parameter ($1, $2…)
// that Postgres receives separately from the SQL text, so a value can never change
// the meaning of the query, whatever characters it contains.
//
//   sql`select * from messages where id = ${id}`  ->  text: "… where id = $1", values: [id]

const QUERY: unique symbol = Symbol('sql-query');

export type Query = {
    readonly [QUERY]: true;
    readonly text: string;
    readonly values: readonly unknown[];
};

export function sql(strings: TemplateStringsArray, ...values: unknown[]): Query {
    let text = strings[0] ?? '';
    for (let index = 0; index < values.length; index++) {
        text += `$${index + 1}${strings[index + 1] ?? ''}`;
    }
    return Object.freeze({ [QUERY]: true as const, text, values: Object.freeze([...values]) });
}

/** Fixed SQL with no values at all (the schema). Only accepts a string literal type. */
export function trustedStatic<T extends string>(text: string extends T ? never : T): Query {
    return Object.freeze({ [QUERY]: true as const, text, values: Object.freeze([]) });
}
