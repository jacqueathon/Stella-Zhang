import {handler} from '../atlas-people/handler.mjs';
Deno.serve((request: Request) => handler(request, (name: string) => Deno.env.get(name)));
