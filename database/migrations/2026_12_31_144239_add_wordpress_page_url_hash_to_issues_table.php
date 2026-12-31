<?php

use App\Domain\WordPress\PageUrlKey;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('issues', function (Blueprint $table): void {
            $table->string('wordpress_page_url_hash', 64)->nullable();
        });

        DB::table('issues')->select(['id', 'page_url'])->orderBy('id')->chunkById(500, function ($issues): void {
            $cases = [];
            $bindings = [];
            $ids = [];

            foreach ($issues as $issue) {
                $cases[] = 'WHEN ? THEN ?';
                $bindings[] = $issue->id;
                $bindings[] = PageUrlKey::hash($issue->page_url) ?? '';
                $ids[] = $issue->id;
            }

            $placeholders = implode(', ', array_fill(0, count($ids), '?'));
            DB::update(
                'UPDATE issues SET wordpress_page_url_hash = CASE id '.implode(' ', $cases)." END WHERE id IN ({$placeholders})",
                [...$bindings, ...$ids],
            );
        });

        Schema::table('issues', function (Blueprint $table): void {
            $table->index(['agency_id', 'property_id', 'wordpress_page_url_hash'], 'issues_wordpress_page_url_idx');
        });
    }

    public function down(): void
    {
        Schema::table('issues', function (Blueprint $table): void {
            $table->dropIndex('issues_wordpress_page_url_idx');
            $table->dropColumn('wordpress_page_url_hash');
        });
    }
};
