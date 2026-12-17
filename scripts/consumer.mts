// Check the emitted public declarations under NodeNext without skipLibCheck.
import { Voice, type DefaultComponent } from "openui-voice";
import { nodeOutput } from "openui-voice/node";

const component: DefaultComponent = "TextContent";
const voice = new Voice({ output: nodeOutput() });
voice.end(`root = ${component}("Hello")`);
await voice.queue.drain();
voice.dispose();
