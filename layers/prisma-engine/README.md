# Prisma Engine Lambda Layer
# ============================
#
# This directory contains the compiled Prisma query engine binary for Amazon Linux 2.
# It is NOT committed to git (listed in .gitignore) because the binary is >50MB.
#
# How to generate:
#   ./scripts/build-prisma-layer.sh
#
# The CI/CD pipeline builds this automatically before `cdk deploy`.
# For a new account, `./scripts/bootstrap-new-account.sh` does this for you.
#
# Expected structure after build:
#   nodejs/
#     node_modules/
#       .prisma/
#         client/
#           libquery_engine-rhel-openssl-1.0.x.so.node
#           schema.prisma
#       @prisma/
#         client/
#           ...
#
# This README is kept so the directory is tracked by git
# and CDK can resolve the path at synth time.
