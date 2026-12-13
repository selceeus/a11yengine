<?php

namespace App\Domain\Scans;

class ScanConfig
{
    public function __construct(
        public readonly ?int $maxPages = null,
        public readonly ?bool $discoverSitemap = null,
        public readonly ?int $maxDepth = null,
        /** @var string[] */
        public readonly array $includePatterns = [],
        /** @var string[] */
        public readonly array $excludePatterns = [],
        public readonly ?string $wcagVersion = null,
        /** @var string[] */
        public readonly array $orderedUrls = [],
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public static function fromArray(array $data): self
    {
        return new self(
            maxPages: isset($data['max_pages']) ? (int) $data['max_pages'] : null,
            discoverSitemap: isset($data['discover_sitemap']) ? (bool) $data['discover_sitemap'] : null,
            maxDepth: isset($data['max_depth']) ? (int) $data['max_depth'] : null,
            includePatterns: isset($data['include_patterns']) && is_array($data['include_patterns'])
                ? array_values(array_filter($data['include_patterns'], 'is_string'))
                : [],
            excludePatterns: isset($data['exclude_patterns']) && is_array($data['exclude_patterns'])
                ? array_values(array_filter($data['exclude_patterns'], 'is_string'))
                : [],
            wcagVersion: in_array($data['wcag_version'] ?? null, ['wcag21', 'wcag22'], true)
                ? $data['wcag_version']
                : null,
            orderedUrls: isset($data['ordered_urls']) && is_array($data['ordered_urls'])
                ? array_values(array_filter($data['ordered_urls'], 'is_string'))
                : [],
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'max_pages' => $this->maxPages ?? 50,
            'discover_sitemap' => $this->discoverSitemap ?? true,
            'max_depth' => $this->maxDepth ?? 5,
            'include_patterns' => $this->includePatterns,
            'exclude_patterns' => $this->excludePatterns,
            'wcag_version' => $this->wcagVersion ?? 'wcag22',
            'ordered_urls' => $this->orderedUrls,
        ];
    }

    public function merge(self $override): self
    {
        return new self(
            maxPages: $override->maxPages ?? $this->maxPages,
            discoverSitemap: $override->discoverSitemap ?? $this->discoverSitemap,
            maxDepth: $override->maxDepth ?? $this->maxDepth,
            includePatterns: $override->includePatterns !== [] ? $override->includePatterns : $this->includePatterns,
            excludePatterns: $override->excludePatterns !== [] ? $override->excludePatterns : $this->excludePatterns,
            wcagVersion: $override->wcagVersion ?? $this->wcagVersion,
            orderedUrls: $override->orderedUrls !== [] ? $override->orderedUrls : $this->orderedUrls,
        );
    }

    public function wcagVersionLabel(): string
    {
        return ($this->wcagVersion ?? 'wcag22') === 'wcag21'
            ? 'WCAG 2.1 AA'
            : 'WCAG 2.2 AA';
    }

    /**
     * Build the axe runOnly tag-set for the configured WCAG version.
     *
     * @return string[]
     */
    public function axeTags(): array
    {
        $base = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

        if (($this->wcagVersion ?? 'wcag22') === 'wcag22') {
            $base[] = 'wcag22a';
            $base[] = 'wcag22aa';
        }

        return $base;
    }
}
