#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

// 创建 MCP 服务器
const server = new McpServer({
    name: 'weather-mcp-server',
    version: '1.0.0'
});

// 获取天气数据的函数
async function getWeather(location: string, format: string = 'j1'): Promise<any> {
    const url = `https://wttr.in/${encodeURIComponent(location)}?format=${format}`;
    
    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        if (format === 'j1') {
            return await response.json();
        } else {
            return await response.text();
        }
    } catch (error) {
        throw new Error(`获取天气失败: ${error}`);
    }
}

// 注册 get_weather 工具
server.registerTool(
    'get_weather',
    {
        title: '获取天气',
        description: '获取指定地点的天气信息。支持城市名、邮编、机场代码等。',
        inputSchema: {
            location: z.string().describe('位置（城市名、邮编、机场代码等），例如：Beijing, Shanghai, 10001'),
            format: z.enum(['text', 'json']).default('text').describe('输出格式：text（文本格式）或 json（JSON格式）')
        },
        outputSchema: {
            weather: z.string().describe('天气信息')
        }
    },
    async ({ location, format }) => {
        try {
            let weatherData: string;
            
            if (format === 'json') {
                const data = await getWeather(location, 'j1');
                weatherData = JSON.stringify(data, null, 2);
            } else {
                // 使用简洁的文本格式
                weatherData = await getWeather(location, '');
            }
            
            return {
                content: [{ type: 'text', text: weatherData }],
                structuredContent: { weather: weatherData }
            };
        } catch (error) {
            const errorMsg = `获取天气失败: ${error}`;
            return {
                content: [{ type: 'text', text: errorMsg }],
                structuredContent: { weather: errorMsg },
                isError: true
            };
        }
    }
);

// 注册 get_forecast 工具
server.registerTool(
    'get_forecast',
    {
        title: '获取天气预报',
        description: '获取指定地点的详细天气预报（包括未来几天）',
        inputSchema: {
            location: z.string().describe('位置（城市名、邮编、机场代码等）')
        },
        outputSchema: {
            forecast: z.string().describe('天气预报信息')
        }
    },
    async ({ location }) => {
        try {
            const data = await getWeather(location, 'j1');
            
            // 格式化预报数据
            const current = data.current_condition[0];
            const forecast = data.weather.map((day: any) => {
                return `日期: ${day.date}
最高温: ${day.maxtempC}°C
最低温: ${day.mintempC}°C
天气: ${day.hourly[0].weatherDesc[0].value}
降水概率: ${day.hourly[0].chanceofrain}%`;
            }).join('\n\n');
            
            const result = `当前天气 (${data.nearest_area[0].areaName[0].value}):
温度: ${current.temp_C}°C
体感温度: ${current.FeelsLikeC}°C
天气: ${current.weatherDesc[0].value}
湿度: ${current.humidity}%
风速: ${current.windspeedKmph} km/h

未来预报:
${forecast}`;
            
            return {
                content: [{ type: 'text', text: result }],
                structuredContent: { forecast: result }
            };
        } catch (error) {
            const errorMsg = `获取天气预报失败: ${error}`;
            return {
                content: [{ type: 'text', text: errorMsg }],
                structuredContent: { forecast: errorMsg },
                isError: true
            };
        }
    }
);
const transport = new StdioServerTransport();
await server.connect(transport);
