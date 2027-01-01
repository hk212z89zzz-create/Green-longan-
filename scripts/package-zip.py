import os
import zipfile

def package_project():
    root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    output_zip = os.path.join(root_dir, 'public', 'nhan-xanh-full-source.zip')

    exclude_dirs = {'node_modules', 'dist', 'dist-server', '.git', '.cache', '.aistudio'}
    exclude_files = {
        'nhan-xanh-full-source.zip',
        'nhan-xanh-source-bundle.txt',
        'nhan-xanh-part1-core.txt',
        'nhan-xanh-part2-ui-docs.txt',
        'nhan-xanh-assets-base64.txt',
    }

    with zipfile.ZipFile(output_zip, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(root_dir):
            dirs[:] = [d for d in dirs if d not in exclude_dirs and not d.startswith('.git')]
            for f in files:
                if f in exclude_files or f.endswith('.pyc'):
                    continue
                if f.startswith('.env') and f != '.env.example':
                    continue
                full_path = os.path.join(root, f)
                arcname = os.path.relpath(full_path, root_dir)
                if arcname.replace(os.sep, '/').startswith('public/assets/aistudio/'):
                    continue
                zipf.write(full_path, arcname)

    size_mb = os.path.getsize(output_zip) / (1024 * 1024)
    print(f"Packaged {output_zip} successfully: {size_mb:.2f} MB")

if __name__ == '__main__':
    package_project()