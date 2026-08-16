import { assessRisk } from './services/risk-engine.js';
import { ScanType } from './types/index.js';

/**
 * Native Model Context Protocol (MCP) server for Model Context Protocol Client / LLM engines.
 * Uses standard stdin/stdout JSON-RPC communication.
 * This adapter is completely read-only and zero-dependency, ensuring maximum reliability.
 */

// Configure logs to go exclusively to stderr to avoid polluting stdout JSON-RPC channel
const mcpLog = (msg: string) => {
  process.stderr.write(`[MCP Server Log] ${msg}\n`);
};

// Start stdin listener
process.stdin.setEncoding('utf8');

let buffer = '';

process.stdin.on('data', async (chunk) => {
  buffer += chunk;

  // Handle multiple JSON-RPC messages separated by newlines
  let newlineIndex;
  while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
    const line = buffer.substring(0, newlineIndex).trim();
    buffer = buffer.substring(newlineIndex + 1);

    if (line) {
      await handleMessage(line);
    }
  }
});

async function handleMessage(rawMessage: string) {
  try {
    const request = JSON.parse(rawMessage);
    mcpLog(`Received message: ${request.method}`);

    if (request.jsonrpc !== '2.0') {
      sendError(request.id, -32600, 'Invalid Request: Not JSON-RPC 2.0');
      return;
    }

    switch (request.method) {
      case 'initialize':
        sendResult(request.id, {
          protocolVersion: '2024-11-05',
          capabilities: {},
          serverInfo: {
            name: 'x402-token-risk-mcp',
            version: '1.0.0',
          },
        });
        break;

      case 'tools/list':
        sendResult(request.id, {
          tools: [
            {
              name: 'scan_token_risk',
              description: 'Performs an advanced on-chain security and market safety risk analysis on an EVM token address (Ethereum or Base). Analyzes honeypots, buy/sell taxes, proxy upgrades, holder distribution, and liquidity levels.',
              inputSchema: {
                type: 'object',
                properties: {
                  target: {
                    type: 'string',
                    description: 'The 40-character hex EVM contract address starting with 0x.',
                  },
                  chain: {
                    type: 'string',
                    description: "The blockchain chain to scan. Supported values: 'ethereum' (or 'eth') and 'base'. Defaults to 'ethereum'.",
                    default: 'ethereum',
                  },
                },
                required: ['target'],
              },
            },
          ],
        });
        break;

      case 'tools/call': {
        const { name, arguments: args } = request.params || {};
        if (name !== 'scan_token_risk') {
          sendError(request.id, -32601, `Method not found: Tool ${name} does not exist`);
          return;
        }

        const target = args?.target;
        const chain = args?.chain || 'ethereum';

        if (!target || typeof target !== 'string') {
          sendResult(request.id, {
            content: [
              {
                type: 'text',
                text: 'Error: Missing or invalid "target" parameter. "target" must be a string EVM address.',
              },
            ],
            isError: true,
          });
          return;
        }

        mcpLog(`Scanning address ${target} on chain ${chain}...`);
        try {
          const result = await assessRisk(target, 'address' as ScanType, chain);
          sendResult(request.id, {
            content: [
              {
                type: 'text',
                text: JSON.stringify(result, null, 2),
              },
            ],
          });
        } catch (err: any) {
          mcpLog(`Error assessing risk: ${err.message || err}`);
          sendResult(request.id, {
            content: [
              {
                type: 'text',
                text: `Error during risk scanning: ${err.message || err}`,
              },
            ],
            isError: true,
          });
        }
        break;
      }

      default:
        sendError(request.id, -32601, `Method not found: ${request.method}`);
        break;
    }
  } catch (err: any) {
    mcpLog(`JSON Parse/Execution error: ${err.message || err}`);
    sendError(null, -32700, 'Parse error');
  }
}

function sendResult(id: any, result: any) {
  const response = {
    jsonrpc: '2.0',
    id,
    result,
  };
  process.stdout.write(JSON.stringify(response) + '\n');
}

function sendError(id: any, code: number, message: string) {
  const response = {
    jsonrpc: '2.0',
    id,
    error: {
      code,
      message,
    },
  };
  process.stdout.write(JSON.stringify(response) + '\n');
}

mcpLog('MCP Token Risk Engine Server started successfully');
