import { afterEach, describe, expect, it } from 'vitest';

import { createGithubEventGit } from './fixtures/githubEventGit';
import { surfaceDeficiencyFixture } from './fixtures/surfaceLedger';
import {
  captureSurfaceLineChanges,
  changedSurfaceTargets,
} from './surfaceLineChanges';

const roots: ReturnType<typeof createGithubEventGit>[] = [];
afterEach(() => {
  for (const repo of roots.splice(0)) repo.cleanup();
});

const fixture = () => {
  const repo = createGithubEventGit();
  roots.push(repo);
  const { site } = surfaceDeficiencyFixture();
  const source = [
    'export default function Page() { return (',
    '<button',
    '  onClick={() => {}}',
    '  >保存',
    '</button>',
    '); }',
  ];
  const file = site.source.file;
  repo.write(file, source.join('\n'));
  const base = repo.commit('比較元');
  return { ...repo, site, source, file, base };
};

describe('固定比較元のUI行差分', () => {
  it('renameでパスだけが変わったsiteは変更扱いにしない', () => {
    const { root, git, commit, site, file, base } = fixture();
    const renamed = 'src/app/renamed page.tsx';
    git('mv', file, renamed);
    const head = commit('rename');
    const changes = captureSurfaceLineChanges(root, base, head);
    expect(
      changes.isSiteChanged({
        ...site,
        source: { ...site.source, file: renamed },
      }),
    ).toBe(false);
  });

  it('rename先でもsiteと重なる行の変更を検出する', () => {
    const { root, git, write, commit, site, file, source, base } = fixture();
    const renamed = 'src/app/renamed page.tsx';
    git('mv', file, renamed);
    source[3] = '  >変更';
    write(renamed, source.join('\n'));
    const head = commit('renameと要素の変更');
    const changes = captureSurfaceLineChanges(root, base, head);
    expect(
      changes.isSiteChanged({
        ...site,
        source: { ...site.source, file: renamed },
      }),
    ).toBe(true);
  });

  it('版管理にまだ載っていない新規ファイルのsiteも変更扱いにする', () => {
    const { root, write, site, source, base } = fixture();
    const file = 'src/app/new-page.tsx';
    write(file, source.join('\n'));
    const changes = captureSurfaceLineChanges(root, base);
    expect(
      changes.isSiteChanged({ ...site, source: { ...site.source, file } }),
    ).toBe(true);
  });

  it('siteより前の行の削除で位置がずれても変更扱いにしない', () => {
    const { root, write, commit, site, file, source } = fixture();
    write(file, ['// 前の行', ...source].join('\n'));
    const base = commit('siteより前の行がある比較元');
    write(file, source.join('\n'));
    const head = commit('siteより前の行を削除');
    const changes = captureSurfaceLineChanges(root, base, head);
    expect(changes.isSiteChanged(site)).toBe(false);
  });

  it('要素の途中の行を削除したときは変更扱いにする', () => {
    const { root, write, commit, site, file, source } = fixture();
    source.splice(3, 0, '  disabled={false}');
    write(file, source.join('\n'));
    const base = commit('属性を持つ比較元');
    source.splice(3, 1);
    write(file, source.join('\n'));
    const head = commit('要素の途中を削除');
    const changes = captureSurfaceLineChanges(root, base, head);
    expect(changes.isSiteChanged(site)).toBe(true);
  });

  it('採取した差分はその後の作業ツリーやindexの変更に影響されない', () => {
    const { root, git, write, site, file, source, base } = fixture();
    source[0] += ' // コメント';
    write(file, source.join('\n'));
    git('add', file);
    const changes = captureSurfaceLineChanges(root, base);
    source[3] = '  >変更';
    write(file, source.join('\n'));
    git('add', file);
    expect(changes.isSiteChanged(site)).toBe(false);
    const current = captureSurfaceLineChanges(root, base);
    expect(current.isSiteChanged(site)).toBe(true);
    expect(current.fingerprint).not.toBe(changes.fingerprint);
    expect(
      captureSurfaceLineChanges(root, base, base).isSiteChanged(site),
    ).toBe(false);
  });
});

describe('bindingの行の変化', () => {
  // site は変えず、mount の site（部品を置いた行）だけを変えた形を作る。
  const withMount = () => {
    const { site, binding } = surfaceDeficiencyFixture();
    const mount = {
      ...site,
      id: 'surface-site:mount',
      source: { ...site.source, file: 'src/app/other.tsx' },
    };
    return {
      site,
      mount,
      analysis: {
        sites: [site, mount],
        bindings: [{ ...binding, mountSiteIds: [mount.id] }],
        diagnostics: [],
        storyReferences: [],
      },
      target: binding.id,
    };
  };
  const changesOf = (changed: ReadonlySet<string>) => () => ({
    base: 'base',
    fingerprint: 'fingerprint',
    revision: 'head',
    isSiteChanged: ({ id }: { id: string }) => changed.has(id),
  });

  it('mountのsiteの行だけを変えたbindingは、変わったものとして扱う', () => {
    const { mount, analysis, target } = withMount();
    expect(
      changedSurfaceTargets(analysis, changesOf(new Set([mount.id])))(target),
    ).toBe(true);
  });

  it('siteもmountも行を変えていなければ、変わっていないものとして扱う', () => {
    const { analysis, target } = withMount();
    expect(changedSurfaceTargets(analysis, changesOf(new Set()))(target)).toBe(
      false,
    );
  });
});
