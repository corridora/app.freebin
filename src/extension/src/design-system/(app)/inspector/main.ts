import { mount } from 'svelte';
import Inspector from './Inspector.svelte';
import './inspector.css';
import type { FreebinInteraction } from '../../../freebinClient';

declare function acquireVsCodeApi(): {
  postMessage(message: { type: 'refresh' }): void;
};

const target = document.getElementById('inspector');
const data = document.getElementById('inspector-data');
if (target && data?.textContent) {
  const { interactions, binUrl, error } = JSON.parse(data.textContent) as {
    interactions: FreebinInteraction[];
    binUrl: string;
    error?: string;
  };
  const vscode = acquireVsCodeApi();
  mount(Inspector, {
    target,
    props: {
      initialInteractions: interactions,
      binUrl,
      initialError: error,
      requestRefresh: () => vscode.postMessage({ type: 'refresh' }),
    },
  });
}
